import {
  getWorktreeExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { projectGroupIdFromRepoId } from '../../../../../shared/folder-workspaces/folder-workspace-worktree'
import { THREAD_HOME_GROUP_PREFIX } from '../../../../../shared/folder-workspaces/thread-home'
import { composeWorktreeHostIdentity } from '../../../../../shared/worktree/host-qualified-identity'
import type { SidebarThread } from '../threads/thread-record'

export type ConversationWorkspaceSelection = {
  workspaceId: string
  hostId: ExecutionHostId | null
}

export type ConversationWorkspaceLabels = {
  home: string
  workspace: string
}

export type ConversationWorkspaceGroup = {
  id: string
  workspaceId: string
  hostId: ExecutionHostId
  repo: SidebarThread['repo']
  repoName: string | null
  workspaceName: string
  home: boolean
  current: boolean
  threads: SidebarThread[]
  latestTimestamp: number
}

export type ConversationWorkspaceScope =
  | { kind: 'all' }
  | { kind: 'current' }
  | { kind: 'workspace'; groupId: string }

function workspaceFields(
  thread: SidebarThread,
  labels: ConversationWorkspaceLabels
): Omit<ConversationWorkspaceGroup, 'current' | 'threads' | 'latestTimestamp'> {
  const projectGroupId = projectGroupIdFromRepoId(thread.worktree.repoId)
  const home = projectGroupId?.startsWith(THREAD_HOME_GROUP_PREFIX) === true
  const hostId = getWorktreeExecutionHostId(thread.worktree, thread.repo ?? undefined)
  return {
    id: composeWorktreeHostIdentity(hostId, thread.worktree.id),
    workspaceId: thread.worktree.id,
    hostId,
    repo: home ? null : thread.repo,
    repoName: home ? null : thread.repo?.displayName.trim() || null,
    workspaceName: home
      ? labels.home
      : thread.worktree.displayName?.trim() || thread.worktree.branch?.trim() || labels.workspace,
    home
  }
}

function currentWorkspaceId(
  currentWorkspace: ConversationWorkspaceSelection | null
): string | null {
  return currentWorkspace
    ? composeWorktreeHostIdentity(
        currentWorkspace.hostId ?? LOCAL_EXECUTION_HOST_ID,
        currentWorkspace.workspaceId
      )
    : null
}

export function groupConversationThreads(args: {
  threads: readonly SidebarThread[]
  closedThreads?: readonly SidebarThread[]
  currentWorkspace: ConversationWorkspaceSelection | null
  labels: ConversationWorkspaceLabels
}): ConversationWorkspaceGroup[] {
  const groupsById = new Map<
    string,
    Omit<ConversationWorkspaceGroup, 'current' | 'latestTimestamp'>
  >()
  for (const thread of [...args.threads, ...(args.closedThreads ?? [])]) {
    const fields = workspaceFields(thread, args.labels)
    const group = groupsById.get(fields.id)
    if (group) {
      group.threads.push(thread)
    } else {
      groupsById.set(fields.id, { ...fields, threads: [thread] })
    }
  }
  const currentId = currentWorkspaceId(args.currentWorkspace)
  return [...groupsById.values()]
    .map((group) => {
      const threads = [...group.threads].sort(
        (left, right) => right.latestTimestamp - left.latestTimestamp
      )
      const latest = threads[0]
      const fields = latest ? workspaceFields(latest, args.labels) : group
      return {
        ...fields,
        current: group.id === currentId,
        threads,
        latestTimestamp: latest?.latestTimestamp ?? 0
      }
    })
    .sort(
      (left, right) =>
        Number(right.current) - Number(left.current) ||
        right.latestTimestamp - left.latestTimestamp ||
        left.workspaceName.localeCompare(right.workspaceName) ||
        (left.repoName ?? '').localeCompare(right.repoName ?? '')
    )
}

export function filterConversationWorkspaceGroups(
  groups: readonly ConversationWorkspaceGroup[],
  scope: ConversationWorkspaceScope
): ConversationWorkspaceGroup[] {
  if (scope.kind === 'all') {
    return [...groups]
  }
  if (scope.kind === 'current') {
    return groups.filter((group) => group.current)
  }
  return groups.filter((group) => group.id === scope.groupId)
}

export function resolveConversationWorkspaceScope(
  groups: readonly ConversationWorkspaceGroup[],
  scope: ConversationWorkspaceScope
): ConversationWorkspaceScope {
  if (scope.kind === 'all') {
    return scope
  }
  if (scope.kind === 'current') {
    return groups.some((group) => group.current) ? scope : { kind: 'all' }
  }
  return groups.some((group) => group.id === scope.groupId) ? scope : { kind: 'all' }
}

export function filterConversationThreadsByScope(args: {
  threads: readonly SidebarThread[]
  scope: ConversationWorkspaceScope
  currentWorkspace: ConversationWorkspaceSelection | null
  labels: ConversationWorkspaceLabels
}): SidebarThread[] {
  if (args.scope.kind === 'all') {
    return [...args.threads]
  }
  const targetId =
    args.scope.kind === 'current' ? currentWorkspaceId(args.currentWorkspace) : args.scope.groupId
  if (!targetId) {
    return []
  }
  return args.threads.filter((thread) => workspaceFields(thread, args.labels).id === targetId)
}
