import { writerForProfile } from '../threads/thread-history-writer'
import type { RemovedConversationWorkspace } from './conversation-workspace-removal-plan'

export {
  planConversationWorkspaceRemoval,
  type RemovedConversationWorkspace
} from './conversation-workspace-removal-plan'

export type ConversationWorkspaceRemoval = RemovedConversationWorkspace & {
  profile: string | null
}

type ConversationWorkspaceRemovalListener = (removal: ConversationWorkspaceRemoval) => boolean

let listener: ConversationWorkspaceRemovalListener | null = null

export function registerConversationWorkspaceRemoval(
  next: ConversationWorkspaceRemovalListener
): () => void {
  listener = next
  return () => {
    if (listener === next) {
      listener = null
    }
  }
}

export async function deleteConversationsForRemovedWorkspace(
  removal: ConversationWorkspaceRemoval
): Promise<void> {
  if (!removal.executionHostId) {
    return
  }
  try {
    if (listener?.(removal) === true) {
      return
    }
  } catch (error) {
    console.warn('Could not remove conversations for the deleted workspace', error)
  }
  if (!removal.profile) {
    return
  }
  try {
    await writerForProfile(removal.profile).removeWorkspace(
      removal.workspaceId,
      removal.executionHostId
    )
  } catch (error) {
    console.warn('Could not remove persisted conversations for the deleted workspace', error)
  }
}
