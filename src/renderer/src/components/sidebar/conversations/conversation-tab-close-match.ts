import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'

type ConversationRecordIdentity = {
  chat: string | null
  workspace: string
  pane: string
}

type ClosedTabIdentity = Pick<Tab, 'id' | 'entityId' | 'contentType' | 'worktreeId'>

export function closedTabConversationKeys(
  records: ReadonlyMap<string, ConversationRecordIdentity>,
  tab: ClosedTabIdentity
): string[] {
  const keys: string[] = []
  for (const [key, record] of records) {
    if (record.workspace !== tab.worktreeId) {
      continue
    }
    const matches =
      tab.contentType === 'agent-session'
        ? record.chat === tab.entityId
        : tab.contentType === 'terminal' &&
          (record.pane === `launch-${tab.id}` || record.pane.startsWith(`${tab.id}:`))
    if (matches) {
      keys.push(key)
    }
  }
  return keys
}
