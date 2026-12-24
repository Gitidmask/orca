import type { MainWindowConversationTarget } from '../../../../../shared/window-ownership/main-window-view-request'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { getStructuredAgentSessionTabsByPaneKey } from '@/components/native-chat/session/status/structured-agent-session-tabs'
import { activateWorktreeAgentPane } from '@/components/sidebar/workspace-card/activity/use-worktree-agent-activation'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { useAppStore } from '@/store'
import { openConversationsPanel } from './conversation-panel-navigation'
import { requestConversationRevealTarget } from './conversation-reveal-request'

export function openConversationTargetInMainWindow(target: MainWindowConversationTarget): void {
  const { worktreeId, paneKey, executionHostId } = target
  const state = useAppStore.getState()
  const parsed = paneKey ? parsePaneKey(paneKey) : null
  const nativeTab = paneKey
    ? getStructuredAgentSessionTabsByPaneKey(state.unifiedTabsByWorktree).get(paneKey)
    : undefined
  const hasNativeTab = nativeTab?.worktreeId === worktreeId
  const hasTerminalTab = Boolean(
    parsed &&
    (state.tabsByWorktree[worktreeId]?.some((tab) => tab.id === parsed.tabId) ||
      state.terminalLayoutsByTabId[parsed.tabId])
  )

  if (paneKey && parsed && (hasNativeTab || hasTerminalTab)) {
    activateWorktreeAgentPane(worktreeId, parsed.tabId, paneKey, executionHostId, {
      revealInSidebar: false
    })
  } else {
    activateAndRevealWorkspace(worktreeId, executionHostId ? { executionHostId } : undefined)
  }
  openConversationsPanel()
  requestConversationRevealTarget(target)
}
