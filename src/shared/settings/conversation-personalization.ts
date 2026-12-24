import type { GlobalSettings } from './global-settings-types'

export const DEFAULT_CONVERSATION_DONE_AFTER_HOURS = 6
export const DEFAULT_SHOW_ORIGINAL_CONVERSATION_PANEL = false
export const DEFAULT_SHOW_CONVERSATION_REVEAL_CURRENT = true
export const DEFAULT_CONVERSATION_WORKSPACE_GROUP_SCALE = 1
export const MIN_CONVERSATION_WORKSPACE_GROUP_SCALE = 0.8
export const MAX_CONVERSATION_WORKSPACE_GROUP_SCALE = 1.5
export const DEFAULT_CONVERSATION_ROW_SCALE = 1
export const MIN_CONVERSATION_ROW_SCALE = 0.8
export const MAX_CONVERSATION_ROW_SCALE = 1.5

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

function normalizeScale(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  defaultScale: number
): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(max, Math.max(min, value))
  }
  return typeof fallback === 'number' && Number.isFinite(fallback)
    ? Math.min(max, Math.max(min, fallback))
    : defaultScale
}

export function normalizeConversationWorkspaceGroupScale(
  value: unknown,
  fallback = DEFAULT_CONVERSATION_WORKSPACE_GROUP_SCALE
): number {
  return normalizeScale(
    value,
    fallback,
    MIN_CONVERSATION_WORKSPACE_GROUP_SCALE,
    MAX_CONVERSATION_WORKSPACE_GROUP_SCALE,
    DEFAULT_CONVERSATION_WORKSPACE_GROUP_SCALE
  )
}

export function normalizeConversationRowScale(
  value: unknown,
  fallback = DEFAULT_CONVERSATION_ROW_SCALE
): number {
  return normalizeScale(
    value,
    fallback,
    MIN_CONVERSATION_ROW_SCALE,
    MAX_CONVERSATION_ROW_SCALE,
    DEFAULT_CONVERSATION_ROW_SCALE
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

export function normalizeConversationPersonalizationSettings(
  value: unknown
): Pick<
  GlobalSettings,
  | 'showOriginalConversationPanel'
  | 'showConversationRevealCurrent'
  | 'conversationDoneAfterHours'
  | 'conversationWorkspaceGroupScale'
  | 'conversationRowScale'
> {
  const candidate: Record<string, unknown> = isRecord(value) ? value : {}
  return {
    showOriginalConversationPanel: candidate.showOriginalConversationPanel === true,
    showConversationRevealCurrent: candidate.showConversationRevealCurrent !== false,
    conversationDoneAfterHours: normalizeConversationDoneAfterHours(
      candidate.conversationDoneAfterHours
    ),
    conversationWorkspaceGroupScale: normalizeConversationWorkspaceGroupScale(
      candidate.conversationWorkspaceGroupScale
    ),
    conversationRowScale: normalizeConversationRowScale(candidate.conversationRowScale)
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

export function selectConversationWorkspaceGroupScale(
  settings: Pick<GlobalSettings, 'conversationWorkspaceGroupScale'> | null | undefined
): number {
  return normalizeConversationWorkspaceGroupScale(settings?.conversationWorkspaceGroupScale)
}

export function selectConversationRowScale(
  settings: Pick<GlobalSettings, 'conversationRowScale'> | null | undefined
): number {
  return normalizeConversationRowScale(settings?.conversationRowScale)
}

export function conversationDoneAfterMs(
  settings: Pick<GlobalSettings, 'conversationDoneAfterHours'> | null | undefined
): number {
  return selectConversationDoneAfterHours(settings) * MS_PER_HOUR
}

export function applyConversationPersonalizationSettingsUpdate(
  target: Partial<GlobalSettings>,
  updates: Partial<GlobalSettings>,
  currentSettings:
    | Pick<
        GlobalSettings,
        'conversationDoneAfterHours' | 'conversationWorkspaceGroupScale' | 'conversationRowScale'
      >
    | null
    | undefined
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
  if ('conversationWorkspaceGroupScale' in updates) {
    target.conversationWorkspaceGroupScale = normalizeConversationWorkspaceGroupScale(
      updates.conversationWorkspaceGroupScale,
      selectConversationWorkspaceGroupScale(currentSettings)
    )
  }
  if ('conversationRowScale' in updates) {
    target.conversationRowScale = normalizeConversationRowScale(
      updates.conversationRowScale,
      selectConversationRowScale(currentSettings)
    )
  }
}
