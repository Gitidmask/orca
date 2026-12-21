import { describe, expect, it } from 'vitest'

describe('conversation reveal current target', () => {
  it('finds the current conversation in open rows', async () => {
    const module = await import('./conversation-reveal-target').catch(() => null)
    expect(module).not.toBeNull()
    expect(
      module!.resolveConversationRevealTarget({
        selectedKey: 'open-row',
        openKeys: ['open-row'],
        doneKeys: ['done-row']
      })
    ).toEqual({ key: 'open-row', done: false })
  })

  it('reports a done row so the list can expand the done section', async () => {
    const module = await import('./conversation-reveal-target').catch(() => null)
    expect(module).not.toBeNull()
    expect(
      module!.resolveConversationRevealTarget({
        selectedKey: 'done-row',
        openKeys: ['open-row'],
        doneKeys: ['done-row']
      })
    ).toEqual({ key: 'done-row', done: true })
  })

  it('returns null when the current conversation is not listed', async () => {
    const module = await import('./conversation-reveal-target').catch(() => null)
    expect(module).not.toBeNull()
    expect(
      module!.resolveConversationRevealTarget({
        selectedKey: 'missing',
        openKeys: ['open-row'],
        doneKeys: ['done-row']
      })
    ).toBeNull()
    expect(
      module!.resolveConversationRevealTarget({
        selectedKey: undefined,
        openKeys: ['open-row'],
        doneKeys: ['done-row']
      })
    ).toBeNull()
  })
})
