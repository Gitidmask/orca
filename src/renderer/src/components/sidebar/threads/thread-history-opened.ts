import type { ActivityThreadSnapshot } from '../../activity/threads/activity-thread-projection'
import {
  isRemovedConversationWorkspace,
  type RemovedConversationWorkspace
} from '../conversations/conversation-workspace-removal-plan'
import {
  mergeThread,
  pendingLaunchForPane,
  type migrateThreadKeys,
  type SavedThread,
  type SidebarThread
} from './thread-record'

export type OpenedThreadHistory = {
  records: Map<string, SavedThread>
  visible: Set<string>
  updates: Map<string, SavedThread>
  removed: string[]
  threads: SidebarThread[]
  doneThreads: SidebarThread[]
}

export function projectOpenedThreadHistory(args: {
  snapshots: readonly { thread: SidebarThread; row: SavedThread | null }[]
  migrated: ReturnType<typeof migrateThreadKeys>
  recent: Map<string, SavedThread>
  removedWorkspaces: ReadonlyMap<string, RemovedConversationWorkspace>
  structuredTabs: ActivityThreadSnapshot['storeData']['structuredTabs']
  now: number
  saving: ReadonlySet<string>
}): OpenedThreadHistory {
  const { snapshots, migrated, recent, removedWorkspaces, structuredTabs, now, saving } = args
  const lookup = (key: string) => recent.get(key) ?? migrated.rows.get(key)
  const updates = new Map(migrated.updates)
  const removed = [...migrated.removed]
  const visible = new Set<string>()
  const records = new Map<string, SavedThread>()
  const threads: SidebarThread[] = []
  const doneThreads: SidebarThread[] = []
  for (const { thread, row } of snapshots) {
    if (row && isRemovedConversationWorkspace(row, removedWorkspaces)) {
      continue
    }
    if (!row) {
      threads.push(thread)
      continue
    }
    if (visible.has(row.key)) {
      continue
    }
    visible.add(row.key)
    const provisional = row.provider
      ? JSON.stringify([row.host, row.workspace, 'terminal', row.agent, row.pane])
      : row.key
    let old = lookup(row.key)
    if (row.pane === `launch-${thread.tab.id}`) {
      records.set(row.pane, old ?? row)
      threads.push(thread)
      continue
    }
    let prior = lookup(provisional)
    // Activity can retain a closed pane until its events expire.
    const deleted = old?.deleted ? old : prior?.deleted ? prior : null
    if (deleted) {
      const reopened = row.chat
        ? structuredTabs.some(
            (tab) =>
              tab.entityId === row.chat &&
              tab.worktreeId === row.workspace &&
              (!tab.executionHostId || tab.executionHostId === row.host)
          )
        : row.pane !== deleted.pane || (row.resumedAt ?? 0) > (deleted.resumedAt ?? deleted.at)
      if (!reopened && !(row.turn && row.turn > (deleted.turn || deleted.at))) {
        if (deleted.key !== row.key) {
          updates.set(row.key, { ...deleted, key: row.key, provider: row.provider })
          removed.push(deleted.key)
        }
        continue
      }
      if (old?.deleted) {
        old = undefined
      }
      if (prior?.deleted) {
        prior = undefined
        if (provisional !== row.key) {
          removed.push(provisional)
        }
      }
    }
    if (provisional !== row.key && prior) {
      visible.add(provisional)
      // Let the pending completion commit or roll back before retiring its key.
      if (saving.has(provisional)) {
        const incoming = { ...row, key: provisional }
        const pending = mergeThread(
          incoming,
          prior,
          undefined,
          now,
          !!thread.tab.customTitle,
          thread.standInTitle
        )
        if (pending !== prior) {
          updates.set(provisional, pending)
        }
        records.set(row.pane, pending)
        const list = pending.done ? doneThreads : threads
        list.push(thread)
        continue
      }
      removed.push(provisional)
    }
    let record = mergeThread(row, old, prior, now, !!thread.tab.customTitle, thread.standInTitle)
    const launch = pendingLaunchForPane(row, thread.tab, lookup)
    if (launch && !record.pendingClose) {
      visible.add(launch.key)
      removed.push(launch.key)
      record = { ...record, pendingClose: launch.pendingClose }
    }
    if (record !== old) {
      updates.set(record.key, record)
    }
    records.set(row.pane, record)
    const list = record.done ? doneThreads : threads
    list.push(
      record.at === thread.latestTimestamp && record.title === thread.paneTitle
        ? thread
        : {
            ...thread,
            latestTimestamp: record.at,
            paneTitle: record.title,
            ...(record.title !== thread.paneTitle && { untitledChat: false })
          }
    )
  }
  return { records, visible, updates, removed, threads, doneThreads }
}
