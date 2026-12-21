export type ConversationPersonalizationSettings = {
  /** Restores the original workspace-level conversation panel; hidden by default. */
  showOriginalConversationPanel?: boolean
  /** Shows the Reveal current control while the global Conversations panel is open. */
  showConversationRevealCurrent?: boolean
  /** Hours without a new user message before an eligible conversation moves to Done. */
  conversationDoneAfterHours?: number
}
