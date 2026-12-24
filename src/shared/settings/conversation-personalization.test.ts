import { describe, expect, it } from 'vitest'
import { getDefaultNotificationSettings } from '../notifications/notification-settings-defaults'
import { createGlobalSettingsFixture } from './global-settings-test-fixture'
import {
  normalizeConversationPersonalizationSettings,
  normalizeConversationDoneAfterHours,
  normalizeConversationRowScale,
  normalizeConversationWorkspaceGroupScale,
  parseConversationDoneAfterHoursInput
} from './conversation-personalization'

describe('conversation personalization settings', () => {
  it('defaults personalization to a hidden original panel, visible reveal control, and a six-hour threshold', () => {
    const defaults = createGlobalSettingsFixture()
    expect(defaults.showOriginalConversationPanel).toBe(false)
    expect(defaults.showConversationRevealCurrent).toBe(true)
    expect(defaults.conversationDoneAfterHours).toBe(6)
    expect(defaults.conversationWorkspaceGroupScale).toBe(1)
    expect(defaults.conversationRowScale).toBe(1)
  })

  it('defaults notification clicks to the existing workspace route', () => {
    const defaults = getDefaultNotificationSettings()
    expect(defaults.openConversationsOnClick).toBe(false)
  })

  it('normalizes invalid and non-positive done thresholds', () => {
    expect(normalizeConversationDoneAfterHours(8)).toBe(8)
    expect(normalizeConversationDoneAfterHours(0)).toBe(6)
    expect(normalizeConversationDoneAfterHours(-2)).toBe(6)
    expect(normalizeConversationDoneAfterHours(Number.POSITIVE_INFINITY)).toBe(6)
    expect(normalizeConversationDoneAfterHours('8')).toBe(6)
  })

  it('parses only positive numeric threshold input', () => {
    expect(parseConversationDoneAfterHoursInput('6')).toBe(6)
    expect(parseConversationDoneAfterHoursInput(' 0.5 ')).toBe(0.5)
    expect(parseConversationDoneAfterHoursInput('')).toBeNull()
    expect(parseConversationDoneAfterHoursInput('0')).toBeNull()
    expect(parseConversationDoneAfterHoursInput('-1')).toBeNull()
    expect(parseConversationDoneAfterHoursInput('abc')).toBeNull()
    expect(parseConversationDoneAfterHoursInput('Infinity')).toBeNull()
  })

  it('clamps conversation scale settings and falls back on invalid values', () => {
    expect(normalizeConversationWorkspaceGroupScale(1.25)).toBe(1.25)
    expect(normalizeConversationWorkspaceGroupScale(0.5)).toBe(0.8)
    expect(normalizeConversationWorkspaceGroupScale(2)).toBe(1.5)
    expect(normalizeConversationWorkspaceGroupScale('1.2')).toBe(1)
    expect(normalizeConversationRowScale(1.1)).toBe(1.1)
    expect(normalizeConversationRowScale(0.1)).toBe(0.8)
    expect(normalizeConversationRowScale(9)).toBe(1.5)
    expect(normalizeConversationRowScale(Number.NaN)).toBe(1)
  })

  it('repairs persisted personalization values without enabling the original panel from truthy strings', () => {
    expect(
      normalizeConversationPersonalizationSettings({
        showOriginalConversationPanel: 'yes',
        showConversationRevealCurrent: 'no',
        conversationDoneAfterHours: -1,
        conversationWorkspaceGroupScale: 0.5,
        conversationRowScale: 9
      })
    ).toEqual({
      showOriginalConversationPanel: false,
      showConversationRevealCurrent: true,
      conversationDoneAfterHours: 6,
      conversationWorkspaceGroupScale: 0.8,
      conversationRowScale: 1.5
    })
    expect(
      normalizeConversationPersonalizationSettings({
        showConversationRevealCurrent: false
      }).showConversationRevealCurrent
    ).toBe(false)
  })
})
