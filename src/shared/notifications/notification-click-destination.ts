export type NotificationClickDestination = 'conversations' | 'workspace' | 'none'

export function notificationClickDestination(input: {
  openConversationsOnClick: boolean
  hasWorkspaceTarget: boolean
}): NotificationClickDestination {
  if (input.openConversationsOnClick) {
    return 'conversations'
  }
  return input.hasWorkspaceTarget ? 'workspace' : 'none'
}
