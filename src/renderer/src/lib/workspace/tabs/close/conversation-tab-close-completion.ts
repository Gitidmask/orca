import type { Tab } from '../../../../../../shared/workspace-layout/tab-groups/tab-types'

type ClosedConversationTab = Pick<Tab, 'id' | 'entityId' | 'contentType' | 'worktreeId'>

type ConversationTabCloseListener = (input: {
  profile: string | null
  tab: ClosedConversationTab
}) => void

let listener: ConversationTabCloseListener | null = null

export function registerConversationTabCloseCompletion(
  next: ConversationTabCloseListener
): () => void {
  listener = next
  return () => {
    if (listener === next) {
      listener = null
    }
  }
}

export function completeConversationsForClosedTab(input: {
  profile: string | null
  tab: ClosedConversationTab
}): void {
  try {
    listener?.(input)
  } catch {
    // A closed tab must not fail its close flow because history persistence is unavailable.
  }
}
