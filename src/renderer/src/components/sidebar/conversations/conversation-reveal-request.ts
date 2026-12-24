import type { MainWindowConversationTarget } from '../../../../../shared/window-ownership/main-window-view-request'

export const CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT = 'orca-reveal-current-conversation-request'

type ConversationRevealRequestDetail = MainWindowConversationTarget | null

let pendingReveal: ConversationRevealRequestDetail | undefined

function requestReveal(detail: ConversationRevealRequestDetail): void {
  pendingReveal = detail
  if (typeof window === 'undefined') {
    return
  }
  window.dispatchEvent(
    new CustomEvent<ConversationRevealRequestDetail>(CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT, {
      detail
    })
  )
}

export function requestConversationRevealCurrent(): void {
  requestReveal(null)
}

export function requestConversationRevealTarget(target: MainWindowConversationTarget): void {
  requestReveal(target)
}

export function consumePendingConversationReveal(): ConversationRevealRequestDetail | undefined {
  const pending = pendingReveal
  pendingReveal = undefined
  return pending
}
