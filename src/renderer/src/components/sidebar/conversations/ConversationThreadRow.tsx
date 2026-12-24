import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { projectGroupIdFromRepoId } from '../../../../../shared/folder-workspaces/folder-workspace-worktree'
import { THREAD_HOME_GROUP_PREFIX } from '../../../../../shared/folder-workspaces/thread-home'
import { ThreadCard, ThreadDoneButton } from '../threads/ThreadCard'
import { ThreadMenu } from '../threads/ThreadMenu'
import type { SidebarThread } from '../threads/thread-record'
import type { ConversationHistory } from './use-conversation-history-source'

export function ConversationThreadRow({
  thread,
  history,
  selected,
  showWorkspaceIdentity,
  renaming,
  deleting,
  focusAfterMove,
  onOpen,
  onBeginRename,
  onRenameChange,
  onRenameCommit,
  onRenameCancel,
  onDelete
}: {
  thread: SidebarThread
  history: ConversationHistory
  selected: boolean
  showWorkspaceIdentity: boolean
  renaming: { paneKey: string; value: string } | null
  deleting: string | null
  focusAfterMove: { current: HTMLButtonElement | null }
  onOpen: (thread: SidebarThread) => void
  onBeginRename: (thread: SidebarThread) => void
  onRenameChange: (paneKey: string, value: string) => void
  onRenameCommit: (thread: SidebarThread, value: string) => void
  onRenameCancel: () => void
  onDelete: (thread: SidebarThread) => void
}): React.JSX.Element {
  const t = useTranslate()
  const record = history.records.get(thread.paneKey)
  const groupId = projectGroupIdFromRepoId(thread.worktree.repoId)
  const home = groupId?.startsWith(THREAD_HOME_GROUP_PREFIX)
  const done = Boolean(record?.done || record?.archived)
  const action = done ? t('threads.reopen', 'Reopen thread') : t('threads.markDone', 'Mark as done')
  const editable = record && history.canEdit(record.key) && deleting !== record.key
  const canToggle = editable && !record.pendingClose && thread.paneKey !== `launch-${thread.tab.id}`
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
      selected={selected}
      showWorkspaceIdentity={showWorkspaceIdentity}
      open={onOpen}
      rename={
        activeRename
          ? {
              value: activeRename.value,
              onChange: (value) => onRenameChange(thread.paneKey, value),
              onCommit: () => onRenameCommit(thread, activeRename.value),
              onCancel: onRenameCancel
            }
          : undefined
      }
      action={
        canToggle ? (
          <ThreadDoneButton
            done={done}
            label={action}
            title={thread.paneTitle.trim()}
            onClick={(event) => {
              if (event.detail === 0 && document.activeElement === event.currentTarget) {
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
      onRename={record.pendingClose ? undefined : () => onBeginRename(thread)}
      disabled={!!deleting}
      onDelete={() => onDelete(thread)}
    >
      {card}
    </ThreadMenu>
  ) : (
    card
  )
}
