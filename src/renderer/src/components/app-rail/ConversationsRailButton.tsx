import React from 'react'
import { MessagesSquare } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { WORKSPACE_LIST_REGION_ID } from './app-rail-layout'
import { navigateFromRail } from './app-rail-navigation'
import { useWorkspaceListRegionPresent } from './workspace-list-region-presence'
import { activateConversationsRailItem } from '@/components/sidebar/conversations/conversation-panel-navigation'
import { useConversationsPanelOpenState } from '@/components/sidebar/conversations/conversation-panel-state'
import {
  APP_RAIL_ICON_SIZE,
  APP_RAIL_ICON_STROKE_WIDTH,
  AppRailButton,
  RailItem
} from './AppRailButton'

export function ConversationsRailButton({
  visible,
  focus
}: {
  visible: boolean
  focus: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('appRail.conversations', 'Conversations')
  const activeView = useAppStoreKey('activeView')
  const conversationsOpen = useConversationsPanelOpenState()
  const active = conversationsOpen && activeView === 'terminal'
  const listRegionPresent = useWorkspaceListRegionPresent()
  return (
    <RailItem tooltip={label}>
      <AppRailButton
        itemId="conversations"
        icon={
          <MessagesSquare
            size={APP_RAIL_ICON_SIZE}
            strokeWidth={APP_RAIL_ICON_STROKE_WIDTH}
            aria-hidden
          />
        }
        label={label}
        active={active}
        aria-expanded={active ? visible : undefined}
        aria-controls={active && listRegionPresent ? WORKSPACE_LIST_REGION_ID : undefined}
        tabStop={focus}
        onClick={() => navigateFromRail(() => activateConversationsRailItem())}
      />
    </RailItem>
  )
}
