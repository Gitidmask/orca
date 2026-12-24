import { useEffect, useMemo, useState } from 'react'
import type { MainWindowConversationTarget } from '../../../../../shared/window-ownership/main-window-view-request'
import { findConversationNotificationTargetThread } from './conversation-notification-target'
import {
  filterConversationThreadsByScope,
  groupConversationThreads,
  resolveConversationWorkspaceScope,
  type ConversationWorkspaceLabels,
  type ConversationWorkspaceScope,
  type ConversationWorkspaceSelection
} from './conversation-workspace-groups'
import type { ConversationHistory } from './use-conversation-history-source'

export function useConversationWorkspaceList({
  history,
  currentWorkspace,
  labels,
  selectedKey,
  revealRequest,
  revealTarget
}: {
  history: ConversationHistory
  currentWorkspace: ConversationWorkspaceSelection | null
  labels: ConversationWorkspaceLabels
  selectedKey?: string
  revealRequest: number
  revealTarget: MainWindowConversationTarget | null
}) {
  const [scope, setScope] = useState<ConversationWorkspaceScope>({ kind: 'all' })
  const allThreads = useMemo(
    () => [
      ...history.threads,
      ...history.doneThreads,
      ...history.closed.threads,
      ...history.closed.doneThreads
    ],
    [history.closed.doneThreads, history.closed.threads, history.doneThreads, history.threads]
  )
  const allGroups = useMemo(
    () =>
      groupConversationThreads({
        threads: [...history.threads, ...history.doneThreads],
        closedThreads: [...history.closed.threads, ...history.closed.doneThreads],
        currentWorkspace,
        labels
      }),
    [
      history.closed.doneThreads,
      history.closed.threads,
      history.doneThreads,
      history.threads,
      currentWorkspace,
      labels
    ]
  )
  const effectiveScope = resolveConversationWorkspaceScope(allGroups, scope)
  const revealThread = useMemo(
    () =>
      revealTarget ? findConversationNotificationTargetThread(allThreads, revealTarget) : undefined,
    [allThreads, revealTarget]
  )
  const revealGroup = useMemo(() => {
    if (!revealTarget) {
      return undefined
    }
    if (revealThread) {
      return allGroups.find((group) =>
        group.threads.some((thread) => thread.paneKey === revealThread.paneKey)
      )
    }
    return allGroups.find(
      (group) =>
        group.workspaceId === revealTarget.worktreeId &&
        (!revealTarget.executionHostId || group.hostId === revealTarget.executionHostId)
    )
  }, [allGroups, revealTarget, revealThread])
  const revealGroupId = revealTarget && !revealThread ? revealGroup?.id : undefined
  const revealKey = revealTarget ? revealThread?.paneKey : undefined
  const [previousRevealRequest, setPreviousRevealRequest] = useState(revealRequest)

  useEffect(() => {
    if (effectiveScope !== scope) {
      setScope(effectiveScope)
    }
  }, [effectiveScope, scope])

  if (revealRequest !== previousRevealRequest) {
    setPreviousRevealRequest(revealRequest)
    const targetGroup = revealTarget
      ? revealGroup
      : selectedKey
        ? allGroups.find((group) => group.threads.some((thread) => thread.paneKey === selectedKey))
        : undefined
    if (targetGroup && effectiveScope.kind !== 'all') {
      const visible =
        effectiveScope.kind === 'current'
          ? targetGroup.current
          : effectiveScope.kind === 'workspace' && targetGroup.id === effectiveScope.groupId
      if (!visible) {
        setScope({ kind: 'all' })
      }
    }
  }

  const scopedThreads = useMemo(
    () =>
      filterConversationThreadsByScope({
        threads: history.threads,
        scope: effectiveScope,
        currentWorkspace,
        labels
      }),
    [currentWorkspace, effectiveScope, history.threads, labels]
  )
  const scopedClosedThreads = useMemo(
    () =>
      filterConversationThreadsByScope({
        threads: history.closed.threads,
        scope: effectiveScope,
        currentWorkspace,
        labels
      }),
    [currentWorkspace, effectiveScope, history.closed.threads, labels]
  )
  const scopedDoneThreads = useMemo(
    () =>
      filterConversationThreadsByScope({
        threads: history.doneThreads,
        scope: effectiveScope,
        currentWorkspace,
        labels
      }),
    [currentWorkspace, effectiveScope, history.doneThreads, labels]
  )
  const scopedClosedDoneThreads = useMemo(
    () =>
      filterConversationThreadsByScope({
        threads: history.closed.doneThreads,
        scope: effectiveScope,
        currentWorkspace,
        labels
      }),
    [currentWorkspace, effectiveScope, history.closed.doneThreads, labels]
  )
  const openGroups = useMemo(
    () =>
      groupConversationThreads({
        threads: scopedThreads,
        closedThreads: scopedClosedThreads,
        currentWorkspace,
        labels
      }),
    [currentWorkspace, labels, scopedClosedThreads, scopedThreads]
  )

  return {
    allGroups,
    effectiveScope,
    setScope,
    scopedThreads,
    scopedClosedThreads,
    scopedDoneThreads,
    scopedClosedDoneThreads,
    openGroups,
    revealKey,
    revealGroupId
  }
}
