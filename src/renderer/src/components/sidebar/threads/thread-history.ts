import { registerThreadChats } from '@/lib/workspace/tabs/close/listed-thread-chats'
import { useThreadSnapshots } from './use-thread-snapshots'
import { useClosedThreads } from './use-closed-threads'
import { restoreCompletion, rollbackReplacement } from './thread-history-writer'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useNow } from '@/lib/window-activity/use-now'
import { migrateThreadKeys, type SavedThread, type SidebarThread } from './thread-record'
export type { SavedThread, SidebarThread } from './thread-record'
import { useActiveThreadRecords } from './use-active-thread-records'
import { useProfileHistory } from './use-profile-history'
import type { Worktree } from '../../../../../shared/worktree/types'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { AgentPaneThread } from '../../activity/threads/activity-thread-types'
import type { ActivityThreadSnapshot } from '../../activity/threads/activity-thread-projection'
import {
  combinedHistoryRows,
  removeConversationWorkspaceRecords,
  useConversationWorkspaceRemovals,
  withoutRemovedWorkspaces
} from './conversation-workspace-removals'
import { projectOpenedThreadHistory } from './thread-history-opened'

const empty = new Map<string, SavedThread>()

export function useThreadHistory(
  live: SidebarThread[],
  store: ActivityThreadSnapshot['storeData'],
  isBot: (worktree: Worktree) => boolean,
  allThreads: AgentPaneThread[]
) {
  const now = useNow(60000)
  const { profile, persistent, history, setHistory, ready, writer } = useProfileHistory()
  const { active, excluded } = useActiveThreadRecords(live, store, allThreads)
  const [saving, setSaving] = useState<ReadonlySet<string>>(() => new Set())
  const workspaceRemovals = useConversationWorkspaceRemovals(store)
  const removedWorkspaces = workspaceRemovals.removed
  const base = useMemo(
    () =>
      history.profile === profile
        ? withoutRemovedWorkspaces(history.rows, removedWorkspaces)
        : empty,
    [history, profile, removedWorkspaces]
  )
  const recent = useMemo(
    () =>
      history.profile === profile
        ? withoutRemovedWorkspaces(history.live ?? empty, removedWorkspaces)
        : empty,
    [history, profile, removedWorkspaces]
  )
  const migrated = useMemo(() => migrateThreadKeys(base, saving), [base, saving])
  const { snapshots, departing, archivedRows } = useThreadSnapshots(active, migrated.rows, recent)
  const opened = useMemo(
    () =>
      projectOpenedThreadHistory({
        snapshots,
        migrated,
        recent,
        removedWorkspaces,
        structuredTabs: store.structuredTabs,
        now,
        saving
      }),
    [migrated, snapshots, recent, removedWorkspaces, store.structuredTabs, now, saving]
  )
  useLayoutEffect(
    () => registerThreadChats({ profile, records: opened.records }),
    [profile, opened.records]
  )
  const closed = useClosedThreads(archivedRows, opened.visible, excluded, store, isBot, now)
  const records = {
    get: (key: string) => opened.records.get(key) ?? closed.records.get(key),
    // Merges preserve the pending object even when both the pane and history key change.
    pending: (stop: NonNullable<SavedThread['pendingClose']>) => {
      for (const rows of [opened.records, closed.records]) {
        for (const row of rows.values()) {
          if (row.pendingClose === stop) {
            return row
          }
        }
      }
      return undefined
    }
  }
  useEffect(() => {
    void writer?.flush()
  }, [writer, now])
  useEffect(() => {
    const changes = new Map(opened.updates)
    for (const key of closed.removed) {
      changes.delete(key)
    }
    const updates = [...changes.values(), ...closed.updates]
    const removed = [...opened.removed, ...closed.removed]
    if (!ready || (!updates.length && !removed.length && !departing.size)) {
      return
    }
    const compact =
      departing.size ||
      removed.length ||
      closed.updates.length ||
      migrated.updates.size ||
      updates.some(
        (row) =>
          row.provider &&
          row.key !== JSON.stringify([row.host, row.workspace, 'terminal', row.agent, row.provider])
      )
    setHistory((previous) => {
      if (!compact && previous.profile === profile) {
        const live = new Map(previous.live)
        for (const row of updates) {
          live.set(row.key, row)
        }
        return { ...previous, live }
      }
      const rows =
        previous.profile === profile
          ? combinedHistoryRows(previous)
          : new Map<string, SavedThread>()
      for (const key of removed) {
        rows.delete(key)
      }
      for (const row of updates) {
        rows.set(row.key, row)
      }
      return { profile, rows }
    })
    void writer?.write(updates, removed)
  }, [opened, closed, departing, migrated, profile, writer, ready, setHistory])
  async function replace(record: SavedThread, marker: SavedThread | null) {
    setHistory((previous) => {
      if (previous.profile !== profile) {
        return previous
      }
      const rows = combinedHistoryRows(previous)
      if (marker) {
        rows.set(record.key, marker)
      } else {
        rows.delete(record.key)
      }
      return { profile, rows }
    })
    if (writer) {
      try {
        await writer.replace(record, marker)
      } catch (error) {
        setHistory((previous) => {
          if (previous.profile !== profile) {
            return previous
          }
          const rows = combinedHistoryRows(previous)
          const restored = rollbackReplacement(rows, record, marker)
          return restored ? { profile, rows: rows.set(restored.key, restored) } : previous
        })
        throw error
      }
    }
  }
  async function setDone(paneKey: string, done: boolean) {
    const record = records.get(paneKey)
    if (!ready || !record || saving.has(record.key) || (persistent && !writer)) {
      return
    }
    const completionAt = Math.max(Date.now(), (record.completionAt ?? 0) + 1)
    const row = {
      ...record,
      archived: undefined,
      done,
      completionAt,
      reopenedAt: done ? undefined : completionAt
    }
    setHistory((previous) => ({ profile, rows: combinedHistoryRows(previous).set(row.key, row) }))
    if (writer) {
      setSaving((keys) => new Set(keys).add(row.key))
      await writer
        .choose(row, record)
        .catch((error) => {
          setHistory((previous) => {
            const latest = previous.live?.get(row.key) ?? previous.rows.get(row.key)
            if (
              previous.profile !== profile ||
              !latest ||
              latest.completionAt !== row.completionAt ||
              latest.done !== row.done ||
              latest.reopenedAt !== row.reopenedAt ||
              latest.turn !== row.turn
            ) {
              return previous
            }
            const restored = restoreCompletion(latest, record)
            return { profile, rows: combinedHistoryRows(previous).set(record.key, restored) }
          })
          throw error
        })
        .finally(() => {
          setSaving((keys) => {
            const remaining = new Set(keys)
            remaining.delete(row.key)
            return remaining
          })
        })
    }
  }
  async function removeWorkspace(workspaceId: string, executionHostId: ExecutionHostId) {
    await removeConversationWorkspaceRecords({
      history,
      extraRecords: [...opened.records.values(), ...closed.records.values()],
      profile,
      setHistory,
      writer,
      target: { workspaceId, executionHostId },
      markRemoved: workspaceRemovals.markRemoved,
      clearRemoved: workspaceRemovals.clearRemoved
    })
  }
  return {
    threads: opened.threads,
    doneThreads: opened.doneThreads,
    closed,
    records,
    ready,
    replace,
    canEdit: (key: string) => (!persistent || !!writer) && !saving.has(key),
    setDone,
    removeWorkspace
  }
}
