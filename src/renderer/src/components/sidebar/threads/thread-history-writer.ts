import { readHistory, saveChanges, type SavedThread } from './thread-record'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { planConversationWorkspaceRemoval } from '../conversations/conversation-workspace-removal-plan'

export function restoreCompletion(latest: SavedThread, record: SavedThread): SavedThread {
  return {
    ...latest,
    completionAt: record.completionAt,
    done: record.done,
    archived: record.archived,
    reopenedAt: record.reopenedAt
  }
}

export function rollbackReplacement(
  rows: ReadonlyMap<string, SavedThread | null>,
  record: SavedThread,
  marker: SavedThread | null
): SavedThread | undefined {
  if ((rows.get(record.key) ?? null) === marker) {
    return record
  }
  // A title or identity change can carry the uncommitted stop onto another snapshot.
  const stop = marker?.pendingClose
  if (stop && !record.pendingClose) {
    for (const row of rows.values()) {
      if (row?.pendingClose === stop) {
        return { ...row, pendingClose: undefined }
      }
    }
  }
  return undefined
}

const writers = new Map<string, ReturnType<typeof createHistoryWriter>>()

export function writerForProfile(profile: string) {
  const writer = writers.get(profile) ?? createHistoryWriter(profile)
  writers.set(profile, writer)
  return writer
}

function createHistoryWriter(profile: string) {
  const pending = new Map<string, SavedThread | null>()
  const choices = new Map<string, SavedThread>()
  let tail = Promise.resolve()
  let queued: Promise<void> | undefined
  async function commit() {
    queued = undefined
    if (!pending.size) {
      return
    }
    const batch = new Map(pending)
    const rows: SavedThread[] = []
    const removed: string[] = []
    for (const [key, row] of batch) {
      if (row) {
        rows.push(row)
      } else {
        removed.push(key)
      }
    }
    await saveChanges(profile, rows, removed)
    for (const [key, row] of batch) {
      if (pending.get(key) === row) {
        pending.delete(key)
      }
    }
  }
  async function remove(rows: readonly SavedThread[]) {
    if (!rows.length) {
      return
    }
    const targets = new Map(rows.map((row) => [row.key, row]))
    for (const key of targets.keys()) {
      pending.set(key, null)
    }
    try {
      while ([...targets.keys()].some((key) => pending.get(key) === null)) {
        await flush()
      }
    } catch (error) {
      for (const [key, row] of targets) {
        if (pending.get(key) === null) {
          pending.set(key, row)
        }
      }
      throw error
    }
  }
  async function removeWorkspace(workspaceId: string, executionHostId: ExecutionHostId) {
    await tail
    const targets = new Map<string, SavedThread>()
    const pendingRows = [...pending.values()].filter((row): row is SavedThread => row !== null)
    for (const row of planConversationWorkspaceRemoval(
      [...(await readHistory(profile)), ...pendingRows],
      { workspaceId, executionHostId }
    )) {
      targets.set(row.key, row)
    }
    await remove([...targets.values()])
  }
  function flush() {
    if (!pending.size || queued) {
      return queued ?? tail
    }
    queued = tail.then(commit)
    tail = queued.catch((error) => console.warn('Could not save thread history', error))
    return queued
  }
  return {
    flush,
    async load() {
      await tail
      const rows = new Map((await readHistory(profile)).map((row) => [row.key, row]))
      for (const [key, row] of pending) {
        if (row) {
          rows.set(key, row)
        } else {
          rows.delete(key)
        }
      }
      return rows
    },
    write(rows: SavedThread[], removed: string[]) {
      for (const key of removed) {
        pending.set(key, null)
      }
      for (const row of rows) {
        pending.set(row.key, row)
      }
      return flush()
    },
    async replace(record: SavedThread, marker: SavedThread | null) {
      pending.set(record.key, marker)
      try {
        await flush()
      } catch (error) {
        const restored = rollbackReplacement(pending, record, marker)
        if (restored) {
          pending.set(restored.key, restored)
        }
        throw error
      }
    },
    async choose(row: SavedThread, record: SavedThread) {
      choices.set(row.key, row)
      pending.set(row.key, row)
      try {
        await flush()
      } catch (error) {
        const latest = pending.get(row.key)
        if (choices.get(row.key) !== row || (latest && latest.turn !== row.turn)) {
          return
        }
        if (latest) {
          pending.set(row.key, restoreCompletion(latest, record))
        }
        throw error
      } finally {
        if (choices.get(row.key) === row) {
          choices.delete(row.key)
        }
      }
    },
    remove,
    removeWorkspace
  }
}
