import type { GlobalSettings } from './global-settings-types'

export const DEFAULT_CONVERSATION_DONE_AFTER_HOURS = 6
export const DEFAULT_SHOW_ORIGINAL_CONVERSATION_PANEL = false
export const DEFAULT_SHOW_CONVERSATION_REVEAL_CURRENT = true

const MS_PER_HOUR = 60 * 60 * 1000
const POSITIVE_NUMBER_INPUT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function isValidConversationDoneAfterHours(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    Number.isFinite(value * MS_PER_HOUR)
  )
}

export function normalizeConversationDoneAfterHours(
  value: unknown,
  fallback = DEFAULT_CONVERSATION_DONE_AFTER_HOURS
): number {
  return isValidConversationDoneAfterHours(value)
    ? value
    : isValidConversationDoneAfterHours(fallback)
      ? fallback
      : DEFAULT_CONVERSATION_DONE_AFTER_HOURS
}

export function parseConversationDoneAfterHoursInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (!POSITIVE_NUMBER_INPUT.test(trimmed)) {
    return null
  }
  const value = Number(trimmed)
  return isValidConversationDoneAfterHours(value) ? value : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

export function normalizeConversationPersonalizationSettings(
  value: unknown
): Pick<
  GlobalSettings,
  'showOriginalConversationPanel' | 'showConversationRevealCurrent' | 'conversationDoneAfterHours'
> {
  const candidate: Record<string, unknown> = isRecord(value) ? value : {}
  return {
    showOriginalConversationPanel: candidate.showOriginalConversationPanel === true,
    showConversationRevealCurrent: candidate.showConversationRevealCurrent !== false,
    conversationDoneAfterHours: normalizeConversationDoneAfterHours(
      candidate.conversationDoneAfterHours
    )
  }
}

export function selectShowOriginalConversationPanel(
  settings: Pick<GlobalSettings, 'showOriginalConversationPanel'> | null | undefined
): boolean {
  return settings?.showOriginalConversationPanel === true
}

export function selectShowConversationRevealCurrent(
  settings: Pick<GlobalSettings, 'showConversationRevealCurrent'> | null | undefined
): boolean {
  return settings?.showConversationRevealCurrent !== false
}

export function selectConversationDoneAfterHours(
  settings: Pick<GlobalSettings, 'conversationDoneAfterHours'> | null | undefined
): number {
  return normalizeConversationDoneAfterHours(settings?.conversationDoneAfterHours)
}

export function conversationDoneAfterMs(
  settings: Pick<GlobalSettings, 'conversationDoneAfterHours'> | null | undefined
): number {
  return selectConversationDoneAfterHours(settings) * MS_PER_HOUR
}

export function applyConversationPersonalizationSettingsUpdate(
  target: Partial<GlobalSettings>,
  updates: Partial<GlobalSettings>,
  currentSettings: Pick<GlobalSettings, 'conversationDoneAfterHours'> | null | undefined
): void {
  if ('showOriginalConversationPanel' in updates) {
    target.showOriginalConversationPanel = updates.showOriginalConversationPanel === true
  }
  if ('showConversationRevealCurrent' in updates) {
    target.showConversationRevealCurrent = updates.showConversationRevealCurrent !== false
  }
  if ('conversationDoneAfterHours' in updates) {
    target.conversationDoneAfterHours = normalizeConversationDoneAfterHours(
      updates.conversationDoneAfterHours,
      selectConversationDoneAfterHours(currentSettings)
    )
  }
}
