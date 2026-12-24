import { describe, expect, it } from 'vitest'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { SidebarThread } from '../threads/thread-record'
import { findConversationNotificationTargetThread } from './conversation-notification-target'

function makeThread(input: {
  paneKey: string
  worktreeId?: string
  hostId?: ExecutionHostId
  saved?: SidebarThread['saved']
}): SidebarThread {
  const worktreeId = input.worktreeId ?? 'repo-a::/repo-a'
  return {
    paneKey: input.paneKey,
    paneTitle: 'Fix login',
    worktree: {
      id: worktreeId,
      repoId: 'repo-a',
      displayName: 'self-custome',
      branch: 'self-custome',
      hostId: input.hostId ?? 'local',
      comment: '',
      linkedIssue: null,
      linkedPR: null,
      linkedLinearIssue: null,
      isArchived: false,
      isUnread: false,
      isPinned: false,
      sortOrder: 0,
      lastActivityAt: 0,
      path: `/repos/${worktreeId}`,
      head: '0000000',
      isBare: false,
      isMainWorktree: false
    },
    repo: {
      id: 'repo-a',
      path: '/repo-a',
      displayName: 'orca',
      badgeColor: '',
      addedAt: 0
    },
    tab: {
      id: 'tab-1',
      worktreeId,
      createdAt: 0,
      ptyId: null,
      title: 'Fix login',
      customTitle: null,
      color: null,
      sortOrder: 0
    },
    agentType: 'claude',
    currentAgentState: null,
    currentAgentEntry: null,
    responsePreview: '',
    latestTimestamp: 100,
    latestEvent: null,
    events: [],
    unread: false,
    ...(input.saved !== undefined ? { saved: input.saved } : {})
  }
}

function saved(
  overrides: Partial<NonNullable<SidebarThread['saved']>> = {}
): NonNullable<SidebarThread['saved']> {
  return {
    key: 'saved-key',
    host: 'local',
    workspace: 'repo-a::/repo-a',
    agent: 'claude',
    title: 'Fix login',
    at: 100,
    chat: null,
    provider: null,
    pane: 'terminal-tab:leaf-1',
    ...overrides
  }
}

describe('conversation notification targets', () => {
  it('matches a live conversation by host-qualified workspace and pane key', () => {
    const live = makeThread({ paneKey: 'terminal-tab:leaf-1' })
    const remote = makeThread({
      paneKey: 'terminal-tab:leaf-1',
      hostId: 'ssh:box'
    })

    expect(
      findConversationNotificationTargetThread([remote, live], {
        worktreeId: 'repo-a::/repo-a',
        paneKey: 'terminal-tab:leaf-1',
        executionHostId: 'local'
      })
    ).toBe(live)
  })

  it('matches a closed saved terminal or chat conversation behind its history key', () => {
    const closedTerminal = makeThread({
      paneKey: 'history:saved-key',
      saved: saved()
    })
    expect(
      findConversationNotificationTargetThread([closedTerminal], {
        worktreeId: 'repo-a::/repo-a',
        paneKey: 'terminal-tab:leaf-1',
        executionHostId: 'local'
      })
    ).toBe(closedTerminal)

    const closedChat = makeThread({
      paneKey: 'history:chat-key',
      saved: saved({ key: 'chat-key', chat: 'session-1' })
    })
    expect(
      findConversationNotificationTargetThread([closedChat], {
        worktreeId: 'repo-a::/repo-a',
        paneKey: chatPaneKey('session-1'),
        executionHostId: 'local'
      })
    ).toBe(closedChat)
  })

  it('does not match another host or a workspace-only notice to a conversation', () => {
    const remote = makeThread({
      paneKey: 'terminal-tab:leaf-1',
      hostId: 'ssh:box'
    })
    expect(
      findConversationNotificationTargetThread([remote], {
        worktreeId: 'repo-a::/repo-a',
        paneKey: 'terminal-tab:leaf-1',
        executionHostId: 'local'
      })
    ).toBeUndefined()
    expect(
      findConversationNotificationTargetThread([remote], {
        worktreeId: 'repo-a::/repo-a',
        executionHostId: 'ssh:box'
      })
    ).toBeUndefined()
  })
})
