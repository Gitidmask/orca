import { describe, expect, it } from 'vitest'
import type { AgentListStatus } from '../../../../../shared/agent-status/presentation/agent-list-status'
import { completionDeadline, type SavedThread } from '../threads/thread-record'
import { planConversationAutoCompletion } from './conversation-auto-completion'

const HOUR_MS = 60 * 60 * 1000
const NOW = 10_000_000_000

type PlannerInput = {
  record: Pick<
    SavedThread,
    'at' | 'turn' | 'reopenedAt' | 'done' | 'archived' | 'deleted' | 'pendingClose'
  >
  status: AgentListStatus
  backgroundWait: boolean
  now: number
  thresholdMs: number
}

function record(overrides: Partial<PlannerInput['record']> = {}): PlannerInput['record'] {
  return {
    at: NOW - 7 * HOUR_MS,
    turn: NOW - 7 * HOUR_MS,
    ...overrides
  }
}

describe('conversation auto completion', () => {
  it('disables the legacy fixed-week timer so the configured threshold owns completion', () => {
    const row: SavedThread = {
      key: 'key',
      host: 'local',
      workspace: 'workspace',
      agent: 'codex',
      title: 'Conversation',
      at: NOW - 7 * HOUR_MS,
      chat: 'chat',
      pane: 'pane',
      provider: null
    }

    expect(completionDeadline(row)).toBe(Number.POSITIVE_INFINITY)
  })

  it('measures inactivity from the last user turn, not later assistant activity', () => {
    expect(
      planConversationAutoCompletion({
        record: record({ at: NOW - HOUR_MS, turn: NOW - 7 * HOUR_MS }),
        status: 'done',
        backgroundWait: false,
        now: NOW,
        thresholdMs: 6 * HOUR_MS
      })
    ).toBe('complete')
  })

  it('never completes a conversation that is waiting for the user', () => {
    for (const status of ['waiting', 'blocked', 'permission'] as const) {
      expect(
        planConversationAutoCompletion({
          record: record(),
          status,
          backgroundWait: false,
          now: NOW,
          thresholdMs: 6 * HOUR_MS
        })
      ).toBe('none')
    }
  })

  it('does not interrupt a main agent that is still working', () => {
    expect(
      planConversationAutoCompletion({
        record: record(),
        status: 'working',
        backgroundWait: false,
        now: NOW,
        thresholdMs: 6 * HOUR_MS
      })
    ).toBe('none')
  })

  it('stops a remaining background task only after the threshold', () => {
    expect(
      planConversationAutoCompletion({
        record: record({ turn: NOW - 5 * HOUR_MS }),
        status: 'monitoring',
        backgroundWait: true,
        now: NOW,
        thresholdMs: 6 * HOUR_MS
      })
    ).toBe('none')
    expect(
      planConversationAutoCompletion({
        record: record({ turn: NOW - 6 * HOUR_MS }),
        status: 'monitoring',
        backgroundWait: true,
        now: NOW,
        thresholdMs: 6 * HOUR_MS
      })
    ).toBe('stop-background-and-complete')
  })

  it('uses a manual reopen as a fresh inactivity checkpoint', () => {
    expect(
      planConversationAutoCompletion({
        record: record({ reopenedAt: NOW - HOUR_MS }),
        status: 'done',
        backgroundWait: false,
        now: NOW,
        thresholdMs: 6 * HOUR_MS
      })
    ).toBe('none')
  })

  it('keeps already completed rows unchanged', () => {
    expect(
      planConversationAutoCompletion({
        record: record({ done: true }),
        status: 'done',
        backgroundWait: false,
        now: NOW,
        thresholdMs: 6 * HOUR_MS
      })
    ).toBe('none')
  })
})
