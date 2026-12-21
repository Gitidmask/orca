import { expect, it } from 'vitest'
import { agentBackgroundWait } from '../../../../../shared/agent-status/lifecycle/agent-background-wait'
import { normalizeAgentStatusEvent } from '@/hooks/ipc-events/agent-status/normalize-agent-status-event'

it('keeps background task evidence through renderer status normalization', () => {
  const normalized = normalizeAgentStatusEvent({
    paneKey: 'pane',
    connectionId: null,
    receivedAt: 100,
    stateStartedAt: 100,
    state: 'working',
    workingMode: 'monitoring',
    prompt: '',
    mainAgent: { state: 'done', outcome: 'success', stateStartedAt: 90 },
    backgroundCommands: ['pnpm test --watch']
  })

  expect(normalized?.backgroundCommands).toEqual(['pnpm test --watch'])
  expect(normalized && agentBackgroundWait(normalized)).not.toBeNull()
})
