import { describe, expect, it } from 'vitest'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { SidebarThread } from '../threads/thread-record'
import {
  filterConversationThreadsByScope,
  filterConversationWorkspaceGroups,
  groupConversationThreads,
  resolveConversationWorkspaceScope,
  type ConversationWorkspaceSelection
} from './conversation-workspace-groups'

const labels = { home: 'Home', workspace: 'Workspace' }

function makeThread(input: {
  paneKey: string
  worktreeId: string
  repoId: string
  repoName: string | null
  workspaceName: string
  hostId: ExecutionHostId
  latestTimestamp: number
}): SidebarThread {
  const repo = input.repoName
    ? {
        id: input.repoId,
        path: `/repos/${input.repoId}`,
        displayName: input.repoName,
        badgeColor: '',
        addedAt: 0
      }
    : null
  return {
    paneKey: input.paneKey,
    paneTitle: input.paneKey,
    worktree: {
      id: input.worktreeId,
      repoId: input.repoId,
      hostId: input.hostId,
      displayName: input.workspaceName,
      branch: input.workspaceName,
      comment: '',
      linkedIssue: null,
      linkedPR: null,
      linkedLinearIssue: null,
      isArchived: false,
      isUnread: false,
      isPinned: false,
      sortOrder: 0,
      lastActivityAt: 0,
      path: `/repos/${input.worktreeId}`,
      head: '0000000',
      isBare: false,
      isMainWorktree: false
    },
    repo,
    tab: {
      id: 'tab-1',
      ptyId: null,
      worktreeId: input.worktreeId,
      title: input.paneKey,
      customTitle: null,
      color: null,
      sortOrder: 0,
      createdAt: 0
    },
    agentType: 'claude',
    currentAgentState: null,
    currentAgentEntry: null,
    responsePreview: '',
    latestTimestamp: input.latestTimestamp,
    latestEvent: null,
    events: [],
    unread: false
  }
}

describe('conversation workspace groups', () => {
  it('groups by host-qualified workspace, marks the current one without reordering, and sorts its threads', () => {
    const worktreeId = 'repo-a::/repo-a'
    const localEarly = makeThread({
      paneKey: 'local-early',
      worktreeId,
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'local',
      latestTimestamp: 100
    })
    const localClosed = makeThread({
      paneKey: 'local-closed',
      worktreeId,
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'local',
      latestTimestamp: 200
    })
    const localLate = makeThread({
      paneKey: 'local-late',
      worktreeId,
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'local',
      latestTimestamp: 400
    })
    const remote = makeThread({
      paneKey: 'remote',
      worktreeId,
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'ssh:box',
      latestTimestamp: 300
    })

    const groups = groupConversationThreads({
      threads: [localEarly, remote, localLate],
      closedThreads: [localClosed],
      currentWorkspace: { workspaceId: worktreeId, hostId: 'ssh:box' },
      labels
    })

    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({
      workspaceId: worktreeId,
      hostId: 'local',
      repoName: 'orca',
      workspaceName: 'self-custome',
      current: false
    })
    expect(groups[0]?.threads.map((thread) => thread.paneKey)).toEqual([
      'local-late',
      'local-closed',
      'local-early'
    ])
    expect(groups[1]).toMatchObject({
      workspaceId: worktreeId,
      hostId: 'ssh:box',
      repoName: 'orca',
      workspaceName: 'self-custome',
      current: true
    })
    expect(groups[1]?.threads.map((thread) => thread.paneKey)).toEqual(['remote'])
  })

  it('sorts workspace groups by workspace name then repository name, ignoring current and activity', () => {
    const alpha = makeThread({
      paneKey: 'alpha',
      worktreeId: 'repo-zeta::/alpha',
      repoId: 'repo-zeta',
      repoName: 'zeta',
      workspaceName: 'alpha',
      hostId: 'local',
      latestTimestamp: 1
    })
    const betaCurrent = makeThread({
      paneKey: 'beta-current',
      worktreeId: 'repo-zeta::/beta-current',
      repoId: 'repo-zeta',
      repoName: 'zeta',
      workspaceName: 'beta',
      hostId: 'local',
      latestTimestamp: 999
    })
    const betaEarly = makeThread({
      paneKey: 'beta-early',
      worktreeId: 'repo-alpha::/beta-early',
      repoId: 'repo-alpha',
      repoName: 'alpha',
      workspaceName: 'beta',
      hostId: 'local',
      latestTimestamp: 2
    })

    const groups = groupConversationThreads({
      threads: [betaCurrent, alpha, betaEarly],
      currentWorkspace: { workspaceId: 'repo-zeta::/beta-current', hostId: 'local' },
      labels
    })

    expect(groups.map((group) => [group.workspaceName, group.repoName, group.current])).toEqual([
      ['alpha', 'zeta', false],
      ['beta', 'alpha', false],
      ['beta', 'zeta', true]
    ])
  })

  it('filters both groups and standalone threads by the selected workspace scope', () => {
    const worktreeId = 'repo-a::/repo-a'
    const local = makeThread({
      paneKey: 'local',
      worktreeId,
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'local',
      latestTimestamp: 200
    })
    const remote = makeThread({
      paneKey: 'remote',
      worktreeId,
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'ssh:box',
      latestTimestamp: 400
    })
    const other = makeThread({
      paneKey: 'other',
      worktreeId: 'repo-b::/repo-b',
      repoId: 'repo-b',
      repoName: 'light-fims',
      workspaceName: 'feat/ultra-outbound-frontend',
      hostId: 'local',
      latestTimestamp: 300
    })
    const currentWorkspace: ConversationWorkspaceSelection = {
      workspaceId: worktreeId,
      hostId: 'ssh:box'
    }
    const groups = groupConversationThreads({
      threads: [local, remote, other],
      currentWorkspace,
      labels
    })
    const localGroup = groups.find((group) => group.hostId === 'local' && group.repoName === 'orca')
    const remoteGroup = groups.find((group) => group.hostId === 'ssh:box')

    expect(filterConversationWorkspaceGroups(groups, { kind: 'current' })).toEqual([remoteGroup])
    expect(
      filterConversationWorkspaceGroups(groups, {
        kind: 'workspace',
        groupId: localGroup!.id
      })
    ).toEqual([localGroup])
    expect(filterConversationWorkspaceGroups(groups, { kind: 'all' })).toEqual(groups)
    expect(
      filterConversationThreadsByScope({
        threads: [local, remote, other],
        scope: { kind: 'current' },
        currentWorkspace,
        labels
      }).map((thread) => thread.paneKey)
    ).toEqual(['remote'])
    expect(
      filterConversationThreadsByScope({
        threads: [local, remote, other],
        scope: { kind: 'workspace', groupId: localGroup!.id },
        currentWorkspace,
        labels
      }).map((thread) => thread.paneKey)
    ).toEqual(['local'])
  })

  it('falls back to all workspaces when a selected scope no longer exists', () => {
    const thread = makeThread({
      paneKey: 'local',
      worktreeId: 'repo-a::/repo-a',
      repoId: 'repo-a',
      repoName: 'orca',
      workspaceName: 'self-custome',
      hostId: 'local',
      latestTimestamp: 200
    })
    const groups = groupConversationThreads({
      threads: [thread],
      currentWorkspace: null,
      labels
    })

    expect(
      resolveConversationWorkspaceScope(groups, {
        kind: 'workspace',
        groupId: 'ssh:gone|repo-a::/repo-a'
      })
    ).toEqual({ kind: 'all' })
    expect(resolveConversationWorkspaceScope(groups, { kind: 'current' })).toEqual({
      kind: 'all'
    })
    expect(
      resolveConversationWorkspaceScope(groups, {
        kind: 'workspace',
        groupId: groups[0]!.id
      })
    ).toEqual({ kind: 'workspace', groupId: groups[0]!.id })
  })
})
