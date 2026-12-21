import { projectGroupIdFromRepoId } from '../../../../../shared/folder-workspaces/folder-workspace-worktree'
import { THREAD_HOME_GROUP_PREFIX } from '../../../../../shared/folder-workspaces/thread-home'
import { watchChatOpenIntent } from '@/lib/agent-session/open/chat-open-intent'
import { cancelPendingBotThreadOpen } from '@/lib/agent-session/open/bot-thread-open-lifecycle'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import {
  captureWorkspaceSelection,
  isWorkspaceSelected
} from '@/lib/workspace/ownership/active-workspace-host'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useDeleteThread } from '../threads/use-delete-thread'
import { ThreadCard, ThreadDoneButton } from '../threads/ThreadCard'
import { ThreadDisplayMenu } from '../threads/ThreadDisplayMenu'
import { ThreadList } from '../threads/ThreadList'
import { ThreadMenu } from '../threads/ThreadMenu'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { SidebarSectionHeader } from '../SidebarSectionHeader'
import type { SidebarThread as AgentPaneThread } from '../threads/thread-history'
import { useActivityThreadActionBindings } from '../../activity/thread-list/use-activity-thread-action-bindings'
import { createThreadOwnerChangeCheck } from '../threads/start-thread'
import { useConversationHistory } from './conversation-history-context'
import { CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT } from './conversation-reveal-current'
import { planConversationRename } from './conversation-rename'
import { renameClosedConversationSession } from './conversation-session-rename'
import { useConversationSelectedKey } from './use-conversation-selected-key'

const loadReopener = () => import('../threads/reopen-thread')
const noBulkThreads: AgentPaneThread[] = []

function findPaneKeyForRecord(
  history: ReturnType<typeof useConversationHistory>['history'],
  recordKey: string
): string | undefined {
  for (const thread of [
    ...history.threads,
    ...history.doneThreads,
    ...history.closed.threads,
    ...history.closed.doneThreads
  ]) {
    if (history.records.get(thread.paneKey)?.key === recordKey) {
      return thread.paneKey
    }
  }
  return undefined
}

export function ConversationsPanel({ onOpen }: { onOpen: () => void }): React.JSX.Element {
  const t = useTranslate()
  const { history, storeData } = useConversationHistory()
  const profile = useAppStoreKey('activeOrcaProfileId')
  const historyRef = useRef(history)
  const listRef = useRef<HTMLDivElement>(null)
  const selectedKey = useConversationSelectedKey(history)
  const [revealRequest, setRevealRequest] = useState(0)
  const [renaming, setRenaming] = useState<{ paneKey: string; value: string } | null>(null)
  const { selectThread, markThreadRead } = useActivityThreadActionBindings({
    visibleThreads: noBulkThreads,
    markAllReadThreads: noBulkThreads,
    acknowledgeAgents: storeData.acknowledgeAgents,
    unacknowledgeAgents: storeData.unacknowledgeAgents
  })
  const reopen = useRef<AbortController | null>(null)
  const confirm = useConfirmationDialog()
  const { deleting, deleteThread } = useDeleteThread(history, reopen)
  const focusAfterMove = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    historyRef.current = history
  }, [history])

  useEffect(() => {
    const previous = focusAfterMove.current
    focusAfterMove.current = null
    if (previous && !previous.isConnected && document.activeElement === document.body) {
      const target =
        listRef.current?.querySelector<HTMLButtonElement>(
          '[data-thread-target][aria-expanded]:enabled'
        ) ?? listRef.current?.querySelector<HTMLButtonElement>('[data-thread-target]')
      target?.focus()
    }
  }, [history.threads, history.doneThreads, history.closed])

  useEffect(
    () => () => {
      reopen.current?.abort()
    },
    [profile]
  )
  useEffect(() => {
    const handleReveal = (): void => setRevealRequest((value) => value + 1)
    window.addEventListener(CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT, handleReveal)
    return () => {
      window.removeEventListener(CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT, handleReveal)
    }
  }, [])
  const beginRename = (thread: AgentPaneThread): void => {
    const current = historyRef.current
    const record = current.records.get(thread.paneKey)
    if (!record || record.pendingClose || deleting === record.key || !current.canEdit(record.key)) {
      return
    }
    setRenaming({ paneKey: thread.paneKey, value: record.title || thread.paneTitle })
  }
  const commitRename = (thread: AgentPaneThread, value: string): void => {
    const current = historyRef.current
    const record = current.records.get(thread.paneKey)
    const plan = planConversationRename({
      saved: Boolean(thread.saved),
      tabId: thread.tab.id,
      currentTitle: record?.title ?? thread.paneTitle,
      value,
      editable: Boolean(record && current.canEdit(record.key) && deleting !== record.key),
      pendingClose: Boolean(record?.pendingClose)
    })
    setRenaming(null)
    if (!record || plan.kind === 'none') {
      return
    }
    if (plan.kind === 'tab') {
      appStoreActions.setTabCustomTitle(plan.tabId, plan.title)
      return
    }
    void current
      .replace(record, { ...record, title: plan.title })
      .then(() => {
        void renameClosedConversationSession(record, plan.title).catch((error) => {
          console.warn('Could not rename the saved conversation session', error)
        })
      })
      .catch(() => {
        toast.error(t('threads.renameError', 'Could not rename the thread.'))
      })
  }

  const open = useMemo(
    () => (thread: AgentPaneThread) => {
      onOpen()
      reopen.current?.abort()
      const saved = thread.saved
      if (saved?.pendingClose) {
        toast.error(
          t('threads.stopUnconfirmed', 'Could not confirm the agent stopped. Retry Delete thread.')
        )
        return
      }
      if (!saved) {
        selectThread(thread)
        if (thread.unread) {
          markThreadRead(thread)
        }
        return
      }
      const recordKey = history.records.get(thread.paneKey)?.key
      cancelPendingBotThreadOpen()
      const intent = watchChatOpenIntent()
      const controller = new AbortController()
      reopen.current = controller
      const initial = useAppStore.getState()
      const selection = captureWorkspaceSelection(initial)
      const tab = selectFrontTab(initial)?.id
      const stale = createThreadOwnerChangeCheck(saved.host)
      const cancelled = () => controller.signal.aborted || stale()
      void loadReopener()
        .then(({ reopenThread }) =>
          cancelled() || intent.moved() || selectFrontTab(useAppStore.getState())?.id !== tab
            ? undefined
            : reopenThread(saved, cancelled, controller.signal, confirm)
        )
        .then(() => {
          if (
            !recordKey ||
            cancelled() ||
            intent.moved() ||
            selectFrontTab(useAppStore.getState())?.id !== tab
          ) {
            return
          }
          const current = historyRef.current
          const paneKey = findPaneKeyForRecord(current, recordKey)
          const record = paneKey ? current.records.get(paneKey) : undefined
          if (
            !paneKey ||
            !record ||
            (!record.done && !record.archived) ||
            !current.canEdit(record.key)
          ) {
            return
          }
          void current.setDone(paneKey, false).catch(() => {
            toast.error(t('threads.reopenError', 'Could not reopen thread'))
          })
        })
        .finally(intent.stop)
        .catch((error) => {
          if (cancelled() || !isWorkspaceSelected(useAppStore.getState(), selection)) {
            return
          }
          toast.error(
            error instanceof Error
              ? error.message
              : t('threads.reopenError', 'Could not reopen thread')
          )
        })
    },
    [onOpen, history, selectThread, markThreadRead, t, confirm]
  )

  return (
    <div data-conversations-panel="" className="flex min-h-0 flex-1 flex-col bg-worktree-sidebar">
      <SidebarSectionHeader
        title={t('appRail.conversations', 'Conversations')}
        sectionId="conversations"
        actions={<ThreadDisplayMenu />}
      />
      {history.ready ? (
        <div className="flex min-h-0 flex-1 flex-col [&>div]:min-h-0 [&>div]:flex-1">
          <ThreadList
            listRef={listRef}
            closed={history.closed}
            threads={history.threads}
            doneThreads={history.doneThreads}
            selectedKey={selectedKey}
            revealRequest={revealRequest}
            renderRow={(thread) => {
              const record = history.records.get(thread.paneKey)
              const groupId = projectGroupIdFromRepoId(thread.worktree.repoId)
              const home = groupId?.startsWith(THREAD_HOME_GROUP_PREFIX)
              const done = Boolean(record?.done || record?.archived)
              const action = done
                ? t('threads.reopen', 'Reopen thread')
                : t('threads.markDone', 'Mark as done')
              const editable = record && history.canEdit(record.key) && deleting !== record.key
              const canToggle =
                editable && !record.pendingClose && thread.paneKey !== `launch-${thread.tab.id}`
              const activeRename = renaming?.paneKey === thread.paneKey ? renaming : null
              const toggleDone = async () => {
                try {
                  await history.setDone(thread.paneKey, !done)
                } catch {
                  toast.error(t('threads.doneError', 'Could not save the thread status.'))
                }
              }
              const card = (
                <ThreadCard
                  key={thread.paneKey}
                  thread={thread}
                  home={home}
                  selected={selectedKey === thread.paneKey}
                  open={open}
                  rename={
                    activeRename
                      ? {
                          value: activeRename.value,
                          onChange: (value) =>
                            setRenaming((current) =>
                              current?.paneKey === thread.paneKey ? { ...current, value } : current
                            ),
                          onCommit: () => commitRename(thread, activeRename.value),
                          onCancel: () => setRenaming(null)
                        }
                      : undefined
                  }
                  action={
                    canToggle ? (
                      <ThreadDoneButton
                        done={done}
                        label={[action, thread.paneTitle].join(' ')}
                        onClick={(event) => {
                          if (
                            event.detail === 0 &&
                            document.activeElement === event.currentTarget
                          ) {
                            focusAfterMove.current = event.currentTarget
                          }
                          void toggleDone()
                        }}
                      />
                    ) : null
                  }
                />
              )
              return editable ? (
                <ThreadMenu
                  key={record.key}
                  done={done}
                  action={action}
                  onToggle={canToggle ? toggleDone : undefined}
                  onRename={record.pendingClose ? undefined : () => beginRename(thread)}
                  disabled={!!deleting}
                  onDelete={() => void deleteThread(thread)}
                >
                  {card}
                </ThreadMenu>
              ) : (
                card
              )
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
