import { describe, expect, it } from 'vitest'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { SavedThread } from '../threads/thread-record'

function row(key: string, workspace: string, host: ExecutionHostId): SavedThread {
  return {
    key,
    host,
    workspace,
    agent: 'codex',
    title: key,
    at: 1,
    chat: null,
    provider: null,
    pane: key
  }
}

describe('conversation workspace removal plan', () => {
  it('selects only records for the deleted workspace and execution host', async () => {
    const module = await import('./conversation-workspace-removal-plan').catch(() => null)
    expect(module).not.toBeNull()
    const rows = [
      row('local-a', 'workspace-a', 'local'),
      row('remote-a', 'workspace-a', 'ssh:remote'),
      row('local-b', 'workspace-b', 'local')
    ]
    expect(
      module!
        .planConversationWorkspaceRemoval(rows, {
          workspaceId: 'workspace-a',
          executionHostId: 'local'
        })
        .map((record) => record.key)
    ).toEqual(['local-a'])
  })

  it('does not guess a host when the removal has no execution host', async () => {
    const module = await import('./conversation-workspace-removal-plan').catch(() => null)
    expect(module).not.toBeNull()
    const rows = [
      row('local-a', 'workspace-a', 'local'),
      row('remote-a', 'workspace-a', 'ssh:remote')
    ]
    expect(
      module!.planConversationWorkspaceRemoval(rows, {
        workspaceId: 'workspace-a',
        executionHostId: undefined
      })
    ).toEqual([])
  })
})
