import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { runtimeTargetForWorkspaceOwner } from '@/lib/workspace/ownership/resolve-owner'
import { useAppStore } from '@/store'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import {
  createStructuredAgentSessionOperationId,
  structuredAgentSessionPayloadFingerprint
} from '../../../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type {
  AgentSessionCancelResult,
  AgentSessionHistoryResult,
  AgentSessionMutationResult
} from '../../../../../shared/agent-session/agent-session-wire'
import { chatPaneKeySessionId } from '../../../../../shared/agent-session/view/chat-pane-address'
import { getWorktreeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { SidebarThread } from '../threads/thread-record'

const BACKGROUND_TASK_FIELDS = {
  turnId: 'background-tasks',
  scope: 'background-tasks'
} as const

export async function stopConversationBackgroundTasks(thread: SidebarThread): Promise<boolean> {
  const sessionId = chatPaneKeySessionId(thread.paneKey)
  if (!sessionId) {
    return false
  }
  const target = runtimeTargetForWorkspaceOwner(useAppStore.getState(), {
    workspaceId: thread.worktree.id,
    hostId: getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined)
  })
  if (!target) {
    return false
  }
  try {
    const history = await callStructuredAgentSession<AgentSessionHistoryResult>(
      target,
      'agentSession.history',
      { sessionId, direction: 'tail', limit: 1 }
    )
    const fence = history.page.fence ?? (!history.ok ? history.fence : undefined) ?? null
    const result = await callStructuredAgentSession<
      AgentSessionMutationResult<AgentSessionCancelResult>
    >(target, 'agentSession.cancel', {
      envelope: {
        sessionId,
        clientOperationId: createStructuredAgentSessionOperationId(createNonSecureContextUuid),
        expectedRuntimeFence: fence,
        payloadFingerprint: structuredAgentSessionPayloadFingerprint({
          method: 'agentSession.cancel',
          sessionId,
          fields: BACKGROUND_TASK_FIELDS
        })
      },
      ...BACKGROUND_TASK_FIELDS
    })
    return result.ok && result.value.cancelled === true
  } catch {
    return false
  }
}
