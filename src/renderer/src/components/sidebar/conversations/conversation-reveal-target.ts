export type ConversationRevealTarget = {
  key: string
  done: boolean
}

export function resolveConversationRevealTarget(input: {
  selectedKey: string | undefined
  openKeys: Iterable<string>
  doneKeys: Iterable<string>
}): ConversationRevealTarget | null {
  if (!input.selectedKey) {
    return null
  }
  for (const key of input.openKeys) {
    if (key === input.selectedKey) {
      return { key, done: false }
    }
  }
  for (const key of input.doneKeys) {
    if (key === input.selectedKey) {
      return { key, done: true }
    }
  }
  return null
}
