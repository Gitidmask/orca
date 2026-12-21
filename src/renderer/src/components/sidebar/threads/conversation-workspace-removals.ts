import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { ActivityThreadSnapshot } from '../../activity/threads/activity-thread-projection'
import {
  conversationWorkspaceRemovalKey,
  isRemovedConversationWorkspace,
  planConversationWorkspaceRemoval,
  type RemovedConversationWorkspace
} from '../conversations/conversation-workspace-removal-plan'
import type { SavedThread } from './thread-record'

export type ConversationHistoryState = {
  profile: string | null
  rows: Map<string, SavedThread>
  live?: Map<string, SavedThread>
}

type ConversationHistorySetter = Dispatch<SetStateAction<ConversationHistoryState>>

type ConfirmedWorkspaceRemoval = {
  workspaceId: string
  executionHostId: ExecutionHostId
}

type ConversationHistoryWriter = {
  remove: (rows: readonly SavedThread[]) => Promise<void>
} | null

export function combinedHistoryRows(history: ConversationHistoryState): Map<string, SavedThread> {
  const rows = new Map(history.rows)
  history.live?.forEach((row, key) => rows.set(key, row))
  return rows
}

export function withoutRemovedWorkspaces(
  rows: Map<string, SavedThread>,
  removed: ReadonlyMap<string, RemovedConversationWorkspace>
): Map<string, SavedThread> {
  if (!removed.size) {
    return rows
  }
  let next: Map<string, SavedThread> | null = null
  for (const [key, row] of rows) {
    if (!removed.has(conversationWorkspaceRemovalKey(row.workspace, row.host))) {
      continue
    }
    next ??= new Map(rows)
    next.delete(key)
  }
  return next ?? rows
}

export function useConversationWorkspaceRemovals(store: ActivityThreadSnapshot['storeData']) {
  const [removed, setRemoved] = useState<ReadonlyMap<string, RemovedConversationWorkspace>>(
    () => new Map()
  )
  const observedAbsent = useRef(new Set<string>())

  useEffect(() => {
    if (!removed.size) {
      return
    }
    const restored: string[] = []
    for (const [key, target] of removed) {
      if (!target.executionHostId) {
        continue
      }
      if (!store.getKnownWorktreeById(target.workspaceId, target.executionHostId)) {
        observedAbsent.current.add(key)
        continue
      }
      if (observedAbsent.current.has(key)) {
        restored.push(key)
      }
    }
    if (!restored.length) {
      return
    }
    const restoredSet = new Set(restored)
    for (const key of restoredSet) {
      observedAbsent.current.delete(key)
    }
    setRemoved((previous) => {
      const next = new Map(previous)
      for (const key of restoredSet) {
        next.delete(key)
      }
      return next
    })
  }, [removed, store])

  return {
    removed,
    isRemoved: (row: Pick<SavedThread, 'workspace' | 'host'>): boolean =>
      isRemovedConversationWorkspace(row, removed),
    markRemoved: (target: ConfirmedWorkspaceRemoval): string => {
      const key = conversationWorkspaceRemovalKey(target.workspaceId, target.executionHostId)
      setRemoved((previous) => {
        if (previous.has(key)) {
          return previous
        }
        return new Map(previous).set(key, target)
      })
      return key
    },
    clearRemoved: (key: string): void => {
      setRemoved((previous) => {
        if (!previous.has(key)) {
          return previous
        }
        const next = new Map(previous)
        next.delete(key)
        return next
      })
    }
  }
}

export async function removeConversationWorkspaceRecords(args: {
  history: ConversationHistoryState
  extraRecords: Iterable<SavedThread>
  profile: string | null
  setHistory: ConversationHistorySetter
  writer: ConversationHistoryWriter
  target: ConfirmedWorkspaceRemoval
  markRemoved: (target: ConfirmedWorkspaceRemoval) => string
  clearRemoved: (key: string) => void
}): Promise<void> {
  const { history, profile, setHistory, writer, target, markRemoved, clearRemoved } = args
  const key = markRemoved(target)
  const known = combinedHistoryRows(history)
  for (const row of args.extraRecords) {
    known.set(row.key, row)
  }
  const matched = planConversationWorkspaceRemoval(known.values(), target)
  if (!matched.length) {
    return
  }
  setHistory((previous) => {
    if (previous.profile !== profile) {
      return previous
    }
    const rows = combinedHistoryRows(previous)
    for (const row of matched) {
      rows.delete(row.key)
    }
    return { profile, rows }
  })
  if (!writer) {
    return
  }
  try {
    await writer.remove(matched)
  } catch (error) {
    clearRemoved(key)
    setHistory((previous) => {
      if (previous.profile !== profile) {
        return previous
      }
      const rows = combinedHistoryRows(previous)
      for (const row of matched) {
        rows.set(row.key, row)
      }
      return { profile, rows }
    })
    throw error
  }
}
