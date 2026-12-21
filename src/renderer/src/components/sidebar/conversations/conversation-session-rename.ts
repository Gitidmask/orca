import { isAiVaultAgent } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { normalizeAgentSessionConversationName } from '../../../../../shared/agent-session/conversation-naming/agent-session-conversation-name'
import { saveTerminalSessionName } from '@/lib/agent-session/history/session-names/terminal-session-names'
import { supportsStructuredAgentSessionRename } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-support'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { SavedThread } from '../threads/thread-record'

export async function renameClosedConversationSession(
  record: SavedThread,
  title: string
): Promise<void> {
  const name = normalizeAgentSessionConversationName(title)
  if (!name) {
    return
  }
  if (record.chat) {
    const target = structuredAgentSessionTargetForHost(record.host)
    if (!target || !(await supportsStructuredAgentSessionRename(target))) {
      return
    }
    await callRuntimeRpc<{ name: string | null; applied: boolean }>(target, 'agentSession.rename', {
      sessionId: record.chat,
      name
    })
    return
  }
  if (record.provider && isAiVaultAgent(record.agent)) {
    saveTerminalSessionName({
      executionHostId: record.host,
      sessionId: record.provider,
      agent: record.agent,
      tabId: `history:${record.key}`,
      title: name
    })
  }
}
