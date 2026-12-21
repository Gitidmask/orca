import { agentBackgroundWait } from '../../../../../shared/agent-status/lifecycle/agent-background-wait'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { SidebarThread } from '../threads/thread-record'

function backgroundCommandsForEntry(entry: AgentStatusEntry): string[] | undefined {
  const raw: unknown = entry.backgroundCommands
  if (!Array.isArray(raw)) {
    return undefined
  }
  const commands = raw.filter((command): command is string => typeof command === 'string')
  return commands.length > 0 ? commands : undefined
}

export function conversationBackgroundWait(thread: SidebarThread): boolean {
  if (thread.currentAgentState === 'monitoring') {
    return true
  }
  const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
  if (!entry) {
    return false
  }
  if (entry.workingMode === 'monitoring') {
    return true
  }
  const backgroundCommands = backgroundCommandsForEntry(entry)
  if (!backgroundCommands) {
    return false
  }
  return (
    agentBackgroundWait({
      state: entry.state,
      workingMode: entry.workingMode,
      mainAgent: entry.mainAgent,
      backgroundCommands
    }) !== null
  )
}

export function conversationWaitingForUser(thread: SidebarThread): boolean {
  const liveState = thread.currentAgentState
  if (liveState === 'waiting' || liveState === 'blocked') {
    return true
  }
  const entry = thread.currentAgentEntry ?? thread.paneEntry
  return entry?.state === 'waiting' || entry?.state === 'blocked'
}
