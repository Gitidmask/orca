import { describe, expect, it } from 'vitest'
import { getDefaultNotificationSettings } from '../notifications/notification-settings-defaults'
import { createGlobalSettingsFixture } from './global-settings-test-fixture'
import {
  normalizeConversationPersonalizationSettings,
  normalizeConversationDoneAfterHours,
  parseConversationDoneAfterHoursInput
} from './conversation-personalization'

describe('conversation personalization settings', () => {
  it('defaults personalization to a hidden original panel, visible reveal control, and a six-hour threshold', () => {
    const defaults = createGlobalSettingsFixture()
    expect(defaults.showOriginalConversationPanel).toBe(false)
    expect(defaults.showConversationRevealCurrent).toBe(true)
    expect(defaults.conversationDoneAfterHours).toBe(6)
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

  it('repairs persisted personalization values without enabling the original panel from truthy strings', () => {
    expect(
      normalizeConversationPersonalizationSettings({
        showOriginalConversationPanel: 'yes',
        showConversationRevealCurrent: 'no',
        conversationDoneAfterHours: -1
      })
    ).toEqual({
      showOriginalConversationPanel: false,
      showConversationRevealCurrent: true,
      conversationDoneAfterHours: 6
    })
    expect(
      normalizeConversationPersonalizationSettings({
        showConversationRevealCurrent: false
      }).showConversationRevealCurrent
    ).toBe(false)
  })
})
