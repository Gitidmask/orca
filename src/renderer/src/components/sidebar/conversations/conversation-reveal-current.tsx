import type { MouseEvent, ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalConversationHistory } from './conversation-history-context'
import { resolveConversationRevealTarget } from './conversation-reveal-target'
import { useConversationSelectedKey } from './use-conversation-selected-key'

export const CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT = 'orca-reveal-current-conversation-request'

export function requestConversationRevealCurrent(): void {
  if (typeof window === 'undefined') {
    return
  }
  window.dispatchEvent(new Event(CONVERSATION_REVEAL_CURRENT_REQUEST_EVENT))
}

export type ConversationRevealCurrentControl = {
  label: string
  reasonText: string | null
  ariaLabel: string
  tooltip: ReactNode
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}

export function useConversationRevealCurrentControl(): ConversationRevealCurrentControl {
  const t = useTranslate()
  const history = useOptionalConversationHistory()?.history ?? null
  const selectedKey = useConversationSelectedKey(history)
  const target =
    history?.ready && selectedKey
      ? resolveConversationRevealTarget({
          selectedKey,
          openKeys: [...history.threads, ...history.closed.threads].map((thread) => thread.paneKey),
          doneKeys: [...history.doneThreads, ...history.closed.doneThreads].map(
            (thread) => thread.paneKey
          )
        })
      : null
  const label = t('sidebar.revealCurrent.label', 'Reveal current')
  const reasonText =
    target === null ? t('sidebar.revealCurrent.noWorkspace', 'Nothing is open') : null
  return {
    label,
    reasonText,
    ariaLabel: reasonText === null ? label : `${label}. ${reasonText}`,
    tooltip:
      reasonText === null ? (
        label
      ) : (
        <span className="flex flex-col">
          <span>{label}</span>
          <span className="opacity-75">{reasonText}</span>
        </span>
      ),
    onClick: (event) => {
      if (reasonText !== null) {
        event.preventDefault()
        return
      }
      requestConversationRevealCurrent()
    }
  }
}
