import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useConversationsPanelOpenState } from '@/components/sidebar/conversations/conversation-panel-state'
import { selectShowConversationRevealCurrent } from '../../../../shared/settings/conversation-personalization'
import { decodeRailListState, selectRailListState } from './app-rail-list-state'

export function useAppRailState(listVisible: boolean) {
  const railListState = useAppStoreFields(
    ['activeView', 'sidebarBody', 'settings', 'appRailIntroStage'],
    selectRailListState
  )
  const activeView = useAppStoreKey('activeView')
  const conversationsOpen = useConversationsPanelOpenState()
  const showConversationRevealCurrent = useAppStoreKey('settings', (settings) =>
    selectShowConversationRevealCurrent(settings)
  )
  const decoded = decodeRailListState(railListState)
  const conversationsActive = conversationsOpen && activeView === 'terminal'
  const workspacesActive = decoded.workspacesActive && !conversationsActive
  return {
    railListState,
    workspacesActive,
    activityActive: decoded.activityActive && !conversationsActive,
    listShowsWorkspaces: decoded.listShowsWorkspaces,
    workspacesListShown: decoded.listShowsWorkspaces && !conversationsActive,
    activityInbox: decoded.activityInbox,
    conversationsActive,
    revealCurrentShown:
      listVisible && (workspacesActive || (conversationsActive && showConversationRevealCurrent)),
    settingsActive: activeView === 'settings'
  }
}
