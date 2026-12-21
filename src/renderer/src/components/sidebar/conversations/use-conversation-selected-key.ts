import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useAppStoreEntry, useAppStoreFields } from '@/store/use-app-store-keys'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import {
  isTerminalLeafId,
  makePaneKey
} from '../../../../../shared/workspace-layout/stable-pane-id'
import type { ConversationHistory } from './use-conversation-history-source'

export function useConversationSelectedKey(
  history: ConversationHistory | null
): string | undefined {
  const front = useAppStoreFields(
    [
      'activeView',
      'activeWorkspaceKey',
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    selectFrontTab
  )
  const terminalId = front?.contentType === 'terminal' ? front.entityId : null
  const leaf = useAppStoreEntry(
    'terminalLayoutsByTabId',
    terminalId,
    (layout) => layout?.activeLeafId
  )
  const launchKey = terminalId && `launch-${terminalId}`
  if (front?.contentType === 'agent-session') {
    return chatPaneKey(front.entityId)
  }
  if (launchKey && history?.records.get(launchKey)) {
    return launchKey
  }
  return terminalId && leaf && isTerminalLeafId(leaf) ? makePaneKey(terminalId, leaf) : undefined
}
