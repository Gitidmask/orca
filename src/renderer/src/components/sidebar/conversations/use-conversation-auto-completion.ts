import { useEffect, useMemo, useRef } from 'react'
import { useNow } from '@/lib/window-activity/use-now'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { conversationDoneAfterMs } from '../../../../../shared/settings/conversation-personalization'
import { activityThreadStatusId } from '../../activity/threads/activity-thread-presentation'
import type { SidebarThread } from '../threads/thread-record'
import {
  conversationBackgroundWait,
  conversationWaitingForUser
} from './conversation-background-wait'
import { stopConversationBackgroundTasks } from './conversation-background-stop'
import { planConversationAutoCompletion } from './conversation-auto-completion'
import type { ConversationHistory } from './use-conversation-history-source'

function findThreadForRecord(
  history: ConversationHistory,
  recordKey: string
): SidebarThread | undefined {
  for (const thread of [...history.threads, ...history.closed.threads]) {
    if (history.records.get(thread.paneKey)?.key === recordKey) {
      return thread
    }
  }
  return undefined
}

export function useConversationAutoCompletion(history: ConversationHistory): void {
  const thresholdMs = useAppStoreKey('settings', conversationDoneAfterMs)
  const clock = useNow(60_000)
  const historyRef = useRef(history)
  const inFlight = useRef(new Set<string>())
  const threads = useMemo(
    () => [...history.threads, ...history.closed.threads],
    [history.threads, history.closed.threads]
  )
  const ready = history.ready

  useEffect(() => {
    historyRef.current = history
  }, [history])

  useEffect(() => {
    const current = historyRef.current
    if (!current.ready) {
      return
    }
    const now = Date.now()
    for (const thread of threads) {
      const record = current.records.get(thread.paneKey)
      if (
        !record ||
        inFlight.current.has(record.key) ||
        record.done ||
        record.archived ||
        record.deleted ||
        record.pendingClose ||
        !current.canEdit(record.key)
      ) {
        continue
      }
      const action = planConversationAutoCompletion({
        record,
        status: conversationWaitingForUser(thread) ? 'waiting' : activityThreadStatusId(thread),
        backgroundWait: conversationBackgroundWait(thread),
        now,
        thresholdMs
      })
      if (action === 'none') {
        continue
      }
      const recordKey = record.key
      const paneKey = thread.paneKey
      inFlight.current.add(recordKey)
      const finish = (): void => {
        inFlight.current.delete(recordKey)
      }
      if (action === 'complete') {
        void current
          .setDone(paneKey, true)
          .catch(() => {})
          .finally(finish)
        continue
      }
      void stopConversationBackgroundTasks(thread)
        .then(async (stopped) => {
          if (!stopped) {
            return
          }
          const latest = historyRef.current
          const latestThread = findThreadForRecord(latest, recordKey)
          const latestRecord = latestThread && latest.records.get(latestThread.paneKey)
          if (
            !latestThread ||
            !latestRecord ||
            !latest.ready ||
            !latest.canEdit(latestRecord.key)
          ) {
            return
          }
          const latestAction = planConversationAutoCompletion({
            record: latestRecord,
            status: conversationWaitingForUser(latestThread)
              ? 'waiting'
              : activityThreadStatusId(latestThread),
            backgroundWait: conversationBackgroundWait(latestThread),
            now: Date.now(),
            thresholdMs
          })
          if (latestAction === 'none') {
            return
          }
          await latest.setDone(latestThread.paneKey, true)
        })
        .catch(() => {})
        .finally(finish)
    }
  }, [clock, ready, thresholdMs, threads])
}
