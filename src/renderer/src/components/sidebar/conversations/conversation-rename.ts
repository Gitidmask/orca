export type ConversationRenamePlan =
  | { kind: 'none' }
  | { kind: 'tab'; tabId: string; title: string | null }
  | { kind: 'history'; title: string }

export function planConversationRename(input: {
  saved: boolean
  tabId: string
  currentTitle: string
  value: string
  editable: boolean
  pendingClose: boolean
}): ConversationRenamePlan {
  if (!input.editable || input.pendingClose) {
    return { kind: 'none' }
  }
  const title = input.value.trim()
  if (input.saved) {
    return title && title !== input.currentTitle ? { kind: 'history', title } : { kind: 'none' }
  }
  if (title === input.currentTitle) {
    return { kind: 'none' }
  }
  return { kind: 'tab', tabId: input.tabId, title: title || null }
}
