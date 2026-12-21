import { describe, expect, it } from 'vitest'

const base = {
  saved: false,
  tabId: 'tab-1',
  currentTitle: 'Original title',
  editable: true,
  pendingClose: false
}

describe('conversation rename plan', () => {
  it('routes a live conversation rename to its tab', async () => {
    const module = await import('./conversation-rename').catch(() => null)
    expect(module).not.toBeNull()
    expect(module!.planConversationRename({ ...base, value: '  New title  ' })).toEqual({
      kind: 'tab',
      tabId: 'tab-1',
      title: 'New title'
    })
  })

  it('lets a live conversation clear its custom title', async () => {
    const module = await import('./conversation-rename').catch(() => null)
    expect(module).not.toBeNull()
    expect(module!.planConversationRename({ ...base, value: '   ' })).toEqual({
      kind: 'tab',
      tabId: 'tab-1',
      title: null
    })
  })

  it('updates a closed conversation through persisted history', async () => {
    const module = await import('./conversation-rename').catch(() => null)
    expect(module).not.toBeNull()
    expect(
      module!.planConversationRename({ ...base, saved: true, value: 'Renamed history row' })
    ).toEqual({ kind: 'history', title: 'Renamed history row' })
  })

  it('does not rename unchanged, empty closed, pending, or non-editable conversations', async () => {
    const module = await import('./conversation-rename').catch(() => null)
    expect(module).not.toBeNull()
    expect(module!.planConversationRename({ ...base, value: 'Original title' })).toEqual({
      kind: 'none'
    })
    expect(module!.planConversationRename({ ...base, saved: true, value: '  ' })).toEqual({
      kind: 'none'
    })
    expect(module!.planConversationRename({ ...base, pendingClose: true, value: 'New' })).toEqual({
      kind: 'none'
    })
    expect(module!.planConversationRename({ ...base, editable: false, value: 'New' })).toEqual({
      kind: 'none'
    })
  })
})
