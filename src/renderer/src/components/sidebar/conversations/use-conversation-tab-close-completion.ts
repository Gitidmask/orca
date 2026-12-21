import { useEffect, useRef } from 'react'
import { registerConversationTabCloseCompletion } from '@/lib/workspace/tabs/close/conversation-tab-close-completion'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { closedTabConversationKeys } from './conversation-tab-close-match'
import type { ConversationHistory } from './use-conversation-history-source'

export function useConversationTabCloseCompletion(history: ConversationHistory): void {
  const profile = useAppStoreKey('activeOrcaProfileId')
  const historyRef = useRef(history)

  useEffect(() => {
    historyRef.current = history
  }, [history])

  useEffect(
    () =>
      registerConversationTabCloseCompletion(({ profile: closedProfile, tab }) => {
        if (closedProfile !== profile) {
          return
        }
        const current = historyRef.current
        if (!current.ready) {
          return
        }
        const identities = new Map(
          [
            ...current.threads,
            ...current.doneThreads,
            ...current.closed.threads,
            ...current.closed.doneThreads
          ].flatMap((thread) => {
            const record = current.records.get(thread.paneKey)
            return record
              ? [
                  [
                    thread.paneKey,
                    {
                      chat: record.chat,
                      workspace: record.workspace,
                      pane: record.pane
                    }
                  ] as const
                ]
              : []
          })
        )
        for (const paneKey of closedTabConversationKeys(identities, tab)) {
          const record = current.records.get(paneKey)
          if (
            !record ||
            record.done ||
            record.archived ||
            record.deleted ||
            !current.canEdit(record.key)
          ) {
            continue
          }
          void current.setDone(paneKey, true).catch(() => {})
        }
      }),
    [profile]
  )
}
