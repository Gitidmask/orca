import { useSyncExternalStore } from 'react'

let open = false
const listeners = new Set<() => void>()

export function isConversationsPanelOpen(): boolean {
  return open
}

export function setConversationsPanelOpen(next: boolean): void {
  if (next === open) {
    return
  }
  open = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getOpen = (): boolean => open

export function useConversationsPanelOpenState(): boolean {
  return useSyncExternalStore(subscribe, getOpen, getOpen)
}
