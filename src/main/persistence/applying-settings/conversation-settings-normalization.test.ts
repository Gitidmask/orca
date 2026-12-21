import { describe, expect, it } from 'vitest'
import { getDefaultNotificationSettings } from '../../../shared/notifications/notification-settings-defaults'
import {
  normalizeNotificationSettings,
  persistedNotificationSettingsRepaired
} from './onboarding-normalization'

describe('conversation notification settings normalization', () => {
  it('keeps notification click routing off by default and rejects non-boolean values', () => {
    const defaults = getDefaultNotificationSettings()
    expect(normalizeNotificationSettings(undefined).openConversationsOnClick).toBe(false)
    expect(
      normalizeNotificationSettings({
        ...defaults,
        openConversationsOnClick: 'true'
      }).openConversationsOnClick
    ).toBe(false)
  })

  it('does not rewrite a profile only because the new click flag was absent', () => {
    const { openConversationsOnClick: _missing, ...legacy } = getDefaultNotificationSettings()
    void _missing
    expect(
      persistedNotificationSettingsRepaired(legacy, normalizeNotificationSettings(legacy))
    ).toBe(false)
  })
})
