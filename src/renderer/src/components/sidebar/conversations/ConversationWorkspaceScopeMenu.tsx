import { ChevronDown } from 'lucide-react'
import { RepoMark } from '@/components/repo/RepoMark'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ConversationWorkspaceGroup,
  ConversationWorkspaceScope
} from './conversation-workspace-groups'

function groupName(group: ConversationWorkspaceGroup): string {
  return group.repoName && group.repoName !== group.workspaceName
    ? `${group.repoName} · ${group.workspaceName}`
    : group.workspaceName
}

export function ConversationWorkspaceScopeMenu({
  groups,
  scope,
  onChange
}: {
  groups: readonly ConversationWorkspaceGroup[]
  scope: ConversationWorkspaceScope
  onChange: (scope: ConversationWorkspaceScope) => void
}): React.JSX.Element {
  const t = useTranslate()
  const currentGroup = groups.find((group) => group.current)
  const selectedGroup =
    scope.kind === 'workspace' ? groups.find((group) => group.id === scope.groupId) : undefined
  const value =
    scope.kind === 'current' || (scope.kind === 'workspace' && selectedGroup?.current)
      ? 'current'
      : selectedGroup
        ? `workspace:${selectedGroup.id}`
        : 'all'
  const triggerLabel =
    value === 'current'
      ? t('threads.currentWorkspace', 'Current workspace')
      : selectedGroup && !selectedGroup.current
        ? groupName(selectedGroup)
        : t('threads.allWorkspaces', 'All workspaces')
  const listedGroups = currentGroup
    ? groups.filter((group) => group.id !== currentGroup.id)
    : groups
  const scopeLabel = t('threads.workspaceScope', 'Filter by workspace')

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost-muted"
              size="toolbar"
              aria-label={`${scopeLabel}: ${triggerLabel}`}
              className="max-w-28 gap-1 px-2 text-xs font-normal"
            >
              <span className="min-w-0 truncate">{triggerLabel}</span>
              <ChevronDown className="size-3 shrink-0 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{`${scopeLabel}: ${triggerLabel}`}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{scopeLabel}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            if (next === 'all') {
              onChange({ kind: 'all' })
            } else if (next === 'current') {
              onChange({ kind: 'current' })
            } else if (next.startsWith('workspace:')) {
              onChange({ kind: 'workspace', groupId: next.slice('workspace:'.length) })
            }
          }}
        >
          <DropdownMenuRadioItem value="all" indicator="check">
            {t('threads.allWorkspaces', 'All workspaces')}
          </DropdownMenuRadioItem>
          {currentGroup && (
            <DropdownMenuRadioItem value="current" indicator="check">
              {t('threads.currentWorkspace', 'Current workspace')}
            </DropdownMenuRadioItem>
          )}
          {listedGroups.length > 0 && <DropdownMenuSeparator />}
          {listedGroups.map((group) => (
            <DropdownMenuRadioItem key={group.id} value={`workspace:${group.id}`} indicator="check">
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                {group.repo && <RepoMark repo={group.repo} />}
                <span className="min-w-0 flex-1 truncate">{group.workspaceName}</span>
                {group.repoName && group.repoName !== group.workspaceName && (
                  <span className="max-w-24 shrink-0 truncate text-2xs text-muted-foreground">
                    {group.repoName}
                  </span>
                )}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
