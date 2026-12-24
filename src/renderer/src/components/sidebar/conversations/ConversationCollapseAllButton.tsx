import React from 'react'
import { SectionCollapseAllButton } from '@/components/sidebar/worktree-list/controls/SectionCollapseAllButton'
import { useTranslate } from '@/i18n/use-translate'

const TOGGLE_ATTRIBUTES = { 'data-conversations-collapse-toggle': '' } as const

export function ConversationCollapseAllButton({
  allCollapsed,
  onToggle
}: {
  allCollapsed: boolean
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SectionCollapseAllButton
      allCollapsed={allCollapsed}
      onToggle={onToggle}
      collapseLabel={t('threads.collapseAllWorkspaces', 'Collapse all workspaces')}
      expandLabel={t('threads.expandAllWorkspaces', 'Expand all workspaces')}
      toggleAttributes={TOGGLE_ATTRIBUTES}
    />
  )
}
