import type { RailNavigationStore } from '@/components/app-rail/app-rail-navigation'
import { returnToTerminalView } from '@/components/app-rail/app-rail-navigation'
import { useAppStore } from '@/store'
import { isConversationsPanelOpen, setConversationsPanelOpen } from './conversation-panel-state'

function defaultRailNavigationStore(): RailNavigationStore {
  return {
    getState: useAppStore.getState,
    setState: (partial) => {
      useAppStore.setState(partial)
    }
  }
}

export function openConversationsPanel(
  store: RailNavigationStore = defaultRailNavigationStore()
): void {
  returnToTerminalView(store)
  const state = store.getState()
  state.setSidebarBody('workspaces')
  setConversationsPanelOpen(true)
  if (!state.sidebarOpen) {
    state.setSidebarOpen(true)
  }
}

export function activateConversationsRailItem(
  store: RailNavigationStore = defaultRailNavigationStore()
): void {
  const state = store.getState()
  if (state.activeView === 'terminal' && isConversationsPanelOpen()) {
    if (state.sidebarOpen) {
      state.toggleSidebar()
      return
    }
  }
  openConversationsPanel(store)
}
