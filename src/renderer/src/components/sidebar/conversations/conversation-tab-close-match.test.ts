import { describe, expect, it } from 'vitest'
import { closedTabConversationKeys } from './conversation-tab-close-match'

type RecordLike = {
  chat: string | null
  workspace: string
  pane: string
}

describe('closed tab conversation matching', () => {
  it('matches a structured chat by workspace and session id', () => {
    const records = new Map<string, RecordLike>([
      ['chat-key', { chat: 'session-1', workspace: 'workspace-1', pane: 'pane-1' }],
      ['other-chat', { chat: 'session-2', workspace: 'workspace-1', pane: 'pane-2' }],
      ['other-workspace', { chat: 'session-1', workspace: 'workspace-2', pane: 'pane-3' }]
    ])

    expect(
      closedTabConversationKeys(records, {
        id: 'tab-1',
        entityId: 'session-1',
        contentType: 'agent-session',
        worktreeId: 'workspace-1'
      })
    ).toEqual(['chat-key'])
  })

  it('matches every pane owned by a closed terminal tab', () => {
    const leafA = '11111111-1111-4111-8111-111111111111'
    const leafB = '22222222-2222-4222-8222-222222222222'
    const records = new Map<string, RecordLike>([
      ['pane-a', { chat: null, workspace: 'workspace-1', pane: `tab-1:${leafA}` }],
      ['pane-b', { chat: null, workspace: 'workspace-1', pane: `tab-1:${leafB}` }],
      ['launch', { chat: null, workspace: 'workspace-1', pane: 'launch-tab-1' }],
      ['other', { chat: null, workspace: 'workspace-1', pane: `tab-2:${leafA}` }]
    ])

    expect(
      closedTabConversationKeys(records, {
        id: 'tab-1',
        entityId: 'terminal-1',
        contentType: 'terminal',
        worktreeId: 'workspace-1'
      })
    ).toEqual(['pane-a', 'pane-b', 'launch'])
  })
})
