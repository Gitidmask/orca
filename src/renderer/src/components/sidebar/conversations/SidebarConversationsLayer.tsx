import { useEffect, type ReactNode } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { ConversationsPanel } from './ConversationsPanel'
import { useConversationsPanelOpenState } from './conversation-panel-state'

export function SidebarConversationsLayer({
  hiddenByRailPage,
  sidebarOpen,
  onOpen,
  children
}: {
  hiddenByRailPage: boolean
  sidebarOpen: boolean
  onOpen: () => void
  children: ReactNode
}): React.JSX.Element {
  const activeView = useAppStoreKey('activeView')
  const conversationsOpen = useConversationsPanelOpenState()
  const visible = conversationsOpen && activeView === 'terminal' && sidebarOpen && !hiddenByRailPage
  useEffect(() => {
    if (visible) {
      onOpen()
      appStoreActions.setAgentDashboardDrawerOpen(false)
    }
  }, [onOpen, visible])
  return (
    <>
      <div
        className="flex min-h-0 flex-1 flex-col"
        inert={visible || undefined}
        aria-hidden={visible || undefined}
      >
        {children}
      </div>
      {visible ? (
        <div className="absolute inset-0 z-30 flex min-h-0 flex-col">
          <ConversationsPanel onOpen={onOpen} />
        </div>
      ) : null}
    </>
  )
}
