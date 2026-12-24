import { chatPaneKeySessionId } from '../../../../../shared/agent-session/view/chat-pane-address'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { MainWindowConversationTarget } from '../../../../../shared/window-ownership/main-window-view-request'
import type { SidebarThread } from '../threads/thread-record'

export function findConversationNotificationTargetThread(
  threads: readonly SidebarThread[],
  target: MainWindowConversationTarget
): SidebarThread | undefined {
  const { paneKey } = target
  if (!paneKey) {
    return undefined
  }
  const chatSessionId = chatPaneKeySessionId(paneKey)
  return threads.find((thread) => {
    if (thread.worktree.id !== target.worktreeId) {
      return false
    }
    if (
      target.executionHostId &&
      getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined) !==
        target.executionHostId
    ) {
      return false
    }
    if (thread.paneKey === paneKey) {
      return true
    }
    const saved = thread.saved
    if (!saved) {
      return false
    }
    return saved.pane === paneKey || (chatSessionId !== null && saved.chat === chatSessionId)
  })
}
