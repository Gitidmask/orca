import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { SavedThread } from '../threads/thread-record'

export type RemovedConversationWorkspace = {
  workspaceId: string
  executionHostId: ExecutionHostId | undefined
}

export function conversationWorkspaceRemovalKey(workspace: string, host: string): string {
  return JSON.stringify([host, workspace])
}

export function isRemovedConversationWorkspace(
  row: Pick<SavedThread, 'workspace' | 'host'>,
  removed: ReadonlyMap<string, RemovedConversationWorkspace>
): boolean {
  return removed.has(conversationWorkspaceRemovalKey(row.workspace, row.host))
}

export function planConversationWorkspaceRemoval(
  rows: Iterable<SavedThread>,
  target: RemovedConversationWorkspace
): SavedThread[] {
  if (!target.executionHostId) {
    return []
  }
  const matched = new Map<string, SavedThread>()
  for (const row of rows) {
    if (row.workspace === target.workspaceId && row.host === target.executionHostId) {
      matched.set(row.key, row)
    }
  }
  return [...matched.values()]
}
