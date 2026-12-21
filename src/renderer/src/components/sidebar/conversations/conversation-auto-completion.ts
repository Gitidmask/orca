import {
  agentListStatusNeedsYou,
  type AgentListStatus
} from '../../../../../shared/agent-status/presentation/agent-list-status'
import type { SavedThread } from '../threads/thread-record'

export type ConversationAutoCompletionAction = 'none' | 'complete' | 'stop-background-and-complete'

type CompletionRecord = Pick<
  SavedThread,
  'at' | 'turn' | 'reopenedAt' | 'done' | 'archived' | 'deleted' | 'pendingClose'
>

export function conversationLastUserInteractionAt(record: CompletionRecord): number {
  const explicit = Math.max(record.turn ?? 0, record.reopenedAt ?? 0)
  return explicit > 0 ? explicit : record.at
}

export function planConversationAutoCompletion(input: {
  record: CompletionRecord | undefined
  status: AgentListStatus
  backgroundWait: boolean
  now: number
  thresholdMs: number
}): ConversationAutoCompletionAction {
  const { record, status, backgroundWait, now, thresholdMs } = input
  if (
    !record ||
    record.done ||
    record.archived ||
    record.deleted ||
    record.pendingClose ||
    !Number.isFinite(thresholdMs) ||
    thresholdMs <= 0
  ) {
    return 'none'
  }
  if (agentListStatusNeedsYou(status)) {
    return 'none'
  }
  const lastInteractionAt = conversationLastUserInteractionAt(record)
  if (
    !Number.isFinite(lastInteractionAt) ||
    lastInteractionAt <= 0 ||
    now - lastInteractionAt < thresholdMs
  ) {
    return 'none'
  }
  if (backgroundWait) {
    return 'stop-background-and-complete'
  }
  if (status === 'working' || status === 'monitoring' || status === 'unverifiable') {
    return 'none'
  }
  return 'complete'
}
