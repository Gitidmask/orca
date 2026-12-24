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
import { useShallow } from '@/store/shallow'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useDeleteThread } from '../threads/use-delete-thread'
import { ThreadDisplayMenu, useThreadDisplay } from '../threads/ThreadDisplayMenu'
import { ThreadList } from '../threads/ThreadList'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { SidebarSectionHeader } from '../SidebarSectionHeader'
import type { SidebarThread as AgentPaneThread } from '../threads/thread-history'
import { useActivityThreadActionBindings } from '../../activity/thread-list/use-activity-thread-action-bindings'
import { createThreadOwnerChangeCheck } from '../threads/start-thread'
import { getActiveSidebarWorkspaceId } from '../../../../../shared/workspace/identity/workspace-scope'
import type { MainWindowConversationTarget } from '../../../../../shared/window-ownership/main-window-view-request'
import { useConversationHistory } from './conversation-history-context'
import {
  CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT,
  consumePendingConversationReveal
} from './conversation-reveal-request'
import { planConversationRename } from './conversation-rename'
import { renameClosedConversationSession } from './conversation-session-rename'
import { useConversationSelectedKey } from './use-conversation-selected-key'
import { useConversationWorkspaceList } from './use-conversation-workspace-list'
import { ConversationThreadRow } from './ConversationThreadRow'
import { ConversationWorkspaceGroupedList } from './ConversationWorkspaceGroupedList'
import { ConversationWorkspaceScopeMenu } from './ConversationWorkspaceScopeMenu'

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
  const display = useThreadDisplay()
  const [revealRequest, setRevealRequest] = useState(0)
  const [revealTarget, setRevealTarget] = useState<MainWindowConversationTarget | null>(null)
  const [renaming, setRenaming] = useState<{ paneKey: string; value: string } | null>(null)
  const [workspaceGroupCollapseTarget, setWorkspaceGroupCollapseTarget] =
    useState<HTMLDivElement | null>(null)
  const currentWorkspace = useAppStoreFields(
    ['activeWorkspaceKey', 'activeWorktreeId', 'activeWorkspaceExecutionHostId'],
    useShallow((state) => {
      const workspaceId = getActiveSidebarWorkspaceId(
        state.activeWorkspaceKey,
        state.activeWorktreeId
      )
      return workspaceId
        ? { workspaceId, hostId: state.activeWorkspaceExecutionHostId ?? null }
        : null
    })
  )
  const labels = useMemo(
    () => ({
      home: t('threads.home', 'Home'),
      workspace: t('threads.workspace', 'Workspace')
    }),
    [t]
  )
  const {
    allGroups,
    effectiveScope,
    setScope,
    scopedThreads,
    scopedClosedThreads,
    scopedDoneThreads,
    scopedClosedDoneThreads,
    openGroups,
    revealKey,
    revealGroupId
  } = useConversationWorkspaceList({
    history,
    currentWorkspace,
    labels,
    selectedKey,
    revealRequest,
    revealTarget
  })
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
  const rememberFocusAfterMove = (element: HTMLButtonElement): void => {
    focusAfterMove.current = element
  }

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
    const handleReveal = (event: Event): void => {
      consumePendingConversationReveal()
      if (!(event instanceof CustomEvent)) {
        return
      }
      const detail: MainWindowConversationTarget | null | undefined = event.detail
      setRevealTarget(detail ?? null)
      setRevealRequest((value) => value + 1)
    }
    window.addEventListener(CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT, handleReveal)
    const pending = consumePendingConversationReveal()
    if (pending !== undefined) {
      setRevealTarget(pending)
      setRevealRequest((value) => value + 1)
    }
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
      setRevealTarget(null)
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

  const renderThreadRow = (
    thread: AgentPaneThread,
    showWorkspaceIdentity = true
  ): React.JSX.Element => (
    <ConversationThreadRow
      thread={thread}
      history={history}
      selected={selectedKey === thread.paneKey}
      showWorkspaceIdentity={showWorkspaceIdentity}
      renaming={renaming}
      deleting={deleting}
      onFocusAfterMove={rememberFocusAfterMove}
      onOpen={open}
      onBeginRename={beginRename}
      onRenameChange={(paneKey, value) =>
        setRenaming((current) => (current?.paneKey === paneKey ? { ...current, value } : current))
      }
      onRenameCommit={commitRename}
      onRenameCancel={() => setRenaming(null)}
      onDelete={(item) => void deleteThread(item)}
    />
  )

  return (
    <div data-conversations-panel="" className="flex min-h-0 flex-1 flex-col bg-worktree-sidebar">
      <SidebarSectionHeader
        title={t('appRail.conversations', 'Conversations')}
        sectionId="conversations"
        titleAccessory={
          display.groupByWorkspace ? (
            <div
              ref={setWorkspaceGroupCollapseTarget}
              className="relative flex shrink-0 items-center empty:hidden"
            />
          ) : undefined
        }
        actions={
          <>
            <ConversationWorkspaceScopeMenu
              groups={allGroups}
              scope={effectiveScope}
              onChange={(next) => {
                setScope(next)
                setRevealTarget(null)
              }}
            />
            <ThreadDisplayMenu />
          </>
        }
      />
      {history.ready ? (
        <div className="flex min-h-0 flex-1 flex-col [&>div]:min-h-0 [&>div]:flex-1">
          {display.groupByWorkspace ? (
            <ConversationWorkspaceGroupedList
              listRef={listRef}
              groups={openGroups}
              doneThreads={scopedDoneThreads}
              closedDoneThreads={scopedClosedDoneThreads}
              selectedKey={selectedKey}
              revealKey={revealKey}
              revealGroupId={revealGroupId}
              revealRequest={revealRequest}
              collapseAllTarget={workspaceGroupCollapseTarget}
              renderRow={renderThreadRow}
            />
          ) : (
            <ThreadList
              listRef={listRef}
              closed={{
                threads: scopedClosedThreads,
                doneThreads: scopedClosedDoneThreads
              }}
              threads={scopedThreads}
              doneThreads={scopedDoneThreads}
              selectedKey={selectedKey}
              revealKey={revealKey}
              revealRequest={revealRequest}
              renderRow={(thread) => renderThreadRow(thread)}
            />
          )}
        </div>
      ) : null}
    </div>
  )
}
