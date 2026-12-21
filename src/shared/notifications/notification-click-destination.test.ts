import { describe, expect, it } from 'vitest'
import { isMainWindowAppView } from '../window-ownership/main-window-view-request'
import { notificationClickDestination } from './notification-click-destination'

describe('notification click destination', () => {
  it('prefers the new conversations panel when enabled, even for workspace notices', () => {
    expect(
      notificationClickDestination({ openConversationsOnClick: true, hasWorkspaceTarget: true })
    ).toBe('conversations')
    expect(
      notificationClickDestination({ openConversationsOnClick: true, hasWorkspaceTarget: false })
    ).toBe('conversations')
  })

  it('keeps the existing routes when the preference is off', () => {
    expect(
      notificationClickDestination({ openConversationsOnClick: false, hasWorkspaceTarget: true })
    ).toBe('workspace')
    expect(
      notificationClickDestination({
        openConversationsOnClick: false,
        hasWorkspaceTarget: false
      })
    ).toBe('none')
  })

  it('accepts conversations as a main-window view request', () => {
    expect(isMainWindowAppView('conversations')).toBe(true)
  })
})
