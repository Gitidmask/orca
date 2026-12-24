import { memo, type ReactNode } from 'react'
import { Check, RotateCcw, ChevronRight } from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { RepoMark } from '@/components/repo/RepoMark'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useThreadDisplay } from './ThreadDisplayMenu'
import { Button } from '@/components/ui/button'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { selectConversationRowScale } from '../../../../../shared/settings/conversation-personalization'
import { formatAgentTypeLabel } from '../../../../../shared/agent-status/presentation/agent-type-label'
import {
  activityThreadStatusId,
  threadAgentStateLabel
} from '../../activity/threads/activity-thread-presentation'
import type { SidebarThread as AgentPaneThread } from './thread-history'
import type { AgentListStatus as ActivityThreadStatusId } from '../../../../../shared/agent-status/presentation/agent-list-status'
import { ThreadRenameInput } from './ThreadRenameInput'

export function ThreadDoneButton({
  done,
  label,
  title,
  onClick
}: {
  done: boolean
  label: string
  title: string
  onClick: React.MouseEventHandler<HTMLButtonElement>
}) {
  const Icon = done ? RotateCcw : Check
  return (
    // Not display:none, which would drop focus as Tab leaves the row.
    <span className="absolute -my-0.5 flex opacity-0 group-hover/thread:pointer-events-auto group-hover/thread:static group-hover/thread:opacity-100 group-has-focus-visible/thread:pointer-events-auto group-has-focus-visible/thread:static group-has-focus-visible/thread:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:static pointer-coarse:opacity-100">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={title ? `${label}: ${title}` : label}
            onClick={onClick}
          >
            <Icon className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={6}>
          {label}
        </TooltipContent>
      </Tooltip>
    </span>
  )
}

// A finished agent is not a Done thread, so it gets an unread dot instead of a check.
function ThreadStatusMark({
  state,
  unread,
  size = 'sm'
}: {
  state: ActivityThreadStatusId
  unread: boolean
  size?: 'sm' | 'md'
}) {
  if (state !== 'done') {
    return <AgentStateDot state={state} title={null} unread={unread} size={size} />
  }
  return unread ? (
    <span className={cn('flex items-center justify-center', size === 'md' ? 'size-3' : 'size-2.5')}>
      <span className={cn('rounded-full bg-unread', size === 'md' ? 'size-2' : 'size-1.5')} />
    </span>
  ) : null
}

export const ThreadCard = memo(function ThreadCard({
  thread,
  selected,
  action,
  home = false,
  open,
  rename,
  showWorkspaceIdentity = true
}: {
  thread: AgentPaneThread
  selected: boolean
  home?: boolean
  action?: ReactNode
  open: (thread: AgentPaneThread) => void
  rename?: {
    value: string
    onChange: (value: string) => void
    onCommit: () => void
    onCancel: () => void
  }
  showWorkspaceIdentity?: boolean
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const display = useThreadDisplay()
  const rowScale = useAppStoreKey('settings', (settings) => selectConversationRowScale(settings))
  const showTime = display.timestamp && thread.latestTimestamp > 0
  const timestamp = useNowSnapshot(
    30000,
    (now) => (showTime ? formatUiShortTimeAgo(thread.latestTimestamp, locale, now) : ''),
    showTime
  )
  const project = thread.repo?.displayName
  const workspace = home
    ? t('threads.home', 'Home')
    : thread.worktree.displayName?.trim() || thread.worktree.branch?.trim()
  const taskTitle =
    thread.paneTitle.trim() || workspace || project || t('threads.untitled', 'New thread')
  const location = [project, workspace !== project && workspace].filter(Boolean).join(' · ')
  const badgeRepo = showWorkspaceIdentity && display.projectBadge && thread.repo
  const showProject =
    showWorkspaceIdentity && (display.projectName || (display.workspaceName && !workspace))
  const subtitle = showWorkspaceIdentity
    ? [
        showProject && project,
        display.workspaceName && !home && (!showProject || workspace !== project) && workspace
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  const pending = !thread.latestEvent && !thread.currentAgentState && !thread.paneEntry
  const status = thread.saved?.pendingClose
    ? t('threads.stopUnconfirmed', 'Could not confirm the agent stopped. Retry Delete thread.')
    : thread.saved
      ? t('threads.closed', 'Closed')
      : pending
        ? t('threads.open', 'Open')
        : null
  const state = activityThreadStatusId(thread)
  const label =
    status ??
    (state === 'done'
      ? thread.unread
        ? t('threads.finishedUnread', 'Agent finished · Unread')
        : t('threads.finished', 'Agent finished')
      : threadAgentStateLabel(thread, t))
  const agent = formatAgentTypeLabel(thread.agentType)
  const showState = !pending && state !== 'idle'
  const grouped = !showWorkspaceIdentity
  const groupedFontSize = 15.6 * rowScale
  const groupedLineHeight = 24 * rowScale
  const groupedRowPadding = 7 * rowScale
  const groupedTimeFontSize = 13.2 * rowScale
  const groupedTimeLineHeight = 20 * rowScale
  return (
    <div
      className={cn(
        'group/thread worktree-agent-row-hover relative rounded-md',
        grouped ? 'text-[15.6px]' : 'text-[13px]',
        selected && 'bg-worktree-sidebar-accent'
      )}
      style={
        grouped
          ? { fontSize: `${groupedFontSize}px`, lineHeight: `${groupedLineHeight}px` }
          : undefined
      }
    >
      {/* A sibling of the action, since buttons cannot nest. */}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-thread-target=""
            data-thread-key={thread.paneKey}
            aria-current={selected || undefined}
            data-current={selected || undefined}
            aria-label={[taskTitle, agent, location, label].filter(Boolean).join(', ')}
            onClick={() => {
              if (!rename) {
                open(thread)
              }
            }}
            className="absolute inset-0 cursor-pointer rounded-md focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
          />
        </TooltipTrigger>
        <TooltipContent
          side="right"
          align="start"
          sideOffset={14}
          variant="notice-card"
          className="pointer-events-none"
          showArrow={false}
        >
          <div className="space-y-2.5 wrap-anywhere">
            <div className="space-y-1">
              <div className="text-[13px] font-semibold leading-5">{taskTitle}</div>
              {location && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  {thread.repo && <RepoMark repo={thread.repo} />}
                  <span>{location}</span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
              <span className="inline-flex items-center gap-1.5">
                <AgentTypeIcon agentType={thread.agentType} size={14} />
                {agent}
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                {showState && !thread.saved && (
                  <ThreadStatusMark state={state} unread={thread.unread} />
                )}
                {label}
              </span>
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
      <div
        className={cn(
          'pointer-events-none relative flex items-start gap-1.5 pl-3 pr-2',
          grouped ? 'py-[7px]' : 'py-1.5'
        )}
        style={
          grouped
            ? { paddingTop: `${groupedRowPadding}px`, paddingBottom: `${groupedRowPadding}px` }
            : undefined
        }
      >
        {badgeRepo && <RepoMark repo={badgeRepo} className="mt-0.5" />}
        {showWorkspaceIdentity && display.agentIcon && (
          <span aria-hidden className="flex h-5 shrink-0 items-center">
            <AgentTypeIcon agentType={thread.agentType} size={14} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <span
            className={cn('flex items-center gap-1.5', grouped ? 'h-6' : 'h-5')}
            style={grouped ? { height: `${groupedLineHeight}px` } : undefined}
          >
            {rename ? (
              <ThreadRenameInput
                value={rename.value}
                ariaLabel={t('threads.renameInput', 'Rename conversation {{title}}', {
                  title: taskTitle
                })}
                onChange={rename.onChange}
                onCommit={rename.onCommit}
                onCancel={rename.onCancel}
              />
            ) : (
              <span
                aria-hidden
                className={cn(
                  'min-w-0 flex-1 truncate',
                  thread.unread
                    ? 'font-medium text-foreground'
                    : selected
                      ? 'text-foreground'
                      : 'text-foreground/70'
                )}
              >
                {taskTitle}
              </span>
            )}
            {action}
            {showTime && (
              <span
                aria-hidden
                className={cn(
                  'shrink-0 tabular-nums',
                  grouped ? 'text-[13.2px] leading-5' : 'text-2xs',
                  selected ? 'text-foreground/80' : 'text-muted-foreground'
                )}
                style={
                  grouped
                    ? {
                        fontSize: `${groupedTimeFontSize}px`,
                        lineHeight: `${groupedTimeLineHeight}px`
                      }
                    : undefined
                }
              >
                {timestamp}
              </span>
            )}
            {/* The empty slot keeps times aligned. */}
            {display.status && (
              <span aria-hidden className={cn('flex shrink-0', grouped ? 'size-3' : 'size-2.5')}>
                {showState && (
                  <ThreadStatusMark
                    state={state}
                    unread={thread.unread}
                    size={grouped ? 'md' : 'sm'}
                  />
                )}
              </span>
            )}
          </span>
          {subtitle && (
            <span aria-hidden className="mt-0.5 block truncate text-2xs text-muted-foreground">
              {subtitle}
            </span>
          )}
        </div>
      </div>
    </div>
  )
})

export function DoneHeader({
  expanded,
  count,
  onToggle
}: {
  expanded: boolean
  count: number
  onToggle: () => void
}) {
  const t = useTranslate()
  return (
    <button
      type="button"
      data-thread-target=""
      disabled={count === 0}
      aria-expanded={expanded}
      onClick={onToggle}
      className="enabled:hover:bg-worktree-sidebar-accent flex h-7 w-full items-center gap-1.5 rounded-md px-3 text-xs font-medium text-muted-foreground enabled:hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
    >
      {t('threads.done', 'Done')}
      <span className="text-2xs font-normal tabular-nums">{count}</span>
      {count > 0 && (
        <ChevronRight className={cn('ml-auto size-3.5 shrink-0', expanded && 'rotate-90')} />
      )}
    </button>
  )
}
