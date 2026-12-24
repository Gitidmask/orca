import { ChevronRight } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { useComposedRefs } from 'radix-ui/internal'
import { RepoMark } from '@/components/repo/RepoMark'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { selectConversationWorkspaceGroupScale } from '../../../../../shared/settings/conversation-personalization'
import { DoneHeader } from '../threads/ThreadCard'
import type { SidebarThread } from '../threads/thread-record'
import { ConversationCollapseAllButton } from './ConversationCollapseAllButton'
import type { ConversationWorkspaceGroup } from './conversation-workspace-groups'

const DONE_HEADER_HEIGHT_PX = 36
const ROW_ESTIMATE_HEIGHT_PX = 50
const emptyThreads: readonly SidebarThread[] = []
const threadKey = (thread: SidebarThread) => thread.paneKey

function WorkspaceGroupHeader({
  group,
  expanded,
  scale,
  onToggle
}: {
  group: ConversationWorkspaceGroup
  expanded: boolean
  scale: number
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const repoName = group.repoName !== group.workspaceName ? group.repoName : null
  const name = repoName ? `${repoName} · ${group.workspaceName}` : group.workspaceName
  const iconSize = 24 * scale
  const actionLabel = expanded
    ? t('threads.collapseWorkspace', 'Collapse {{workspace}}', { workspace: name })
    : t('threads.expandWorkspace', 'Expand {{workspace}}', { workspace: name })
  return (
    <button
      type="button"
      data-workspace-group-toggle={group.id}
      aria-expanded={expanded}
      aria-label={actionLabel}
      onClick={onToggle}
      className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-muted-foreground hover:bg-worktree-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
    >
      <ChevronRight
        aria-hidden
        className={cn('size-3.5 shrink-0 transition-transform', expanded && 'rotate-90')}
      />
      {group.repo && (
        <RepoMark
          repo={group.repo}
          size="lg"
          style={{
            width: iconSize,
            height: iconSize,
            fontSize: `${iconSize * 0.75}px`
          }}
        />
      )}
      <span
        className="min-w-0 flex-1 truncate"
        style={{ fontSize: `${14 * scale}px`, lineHeight: `${20 * scale}px` }}
      >
        {repoName && <span className="text-muted-foreground">{repoName} · </span>}
        <span className="font-semibold text-foreground">{group.workspaceName}</span>
      </span>
      {group.current && (
        <span className="shrink-0 rounded bg-worktree-sidebar-accent px-1.5 py-0.5 text-2xs font-medium text-muted-foreground">
          {t('threads.currentLabel', 'Current')}
        </span>
      )}
      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-worktree-sidebar-accent px-1.5 text-xs tabular-nums text-muted-foreground">
        {group.threads.length}
      </span>
    </button>
  )
}

export function ConversationWorkspaceGroupedList({
  groups,
  doneThreads,
  closedDoneThreads = emptyThreads,
  selectedKey,
  revealKey,
  revealGroupId,
  revealRequest,
  renderRow,
  listRef,
  collapseAllTarget
}: {
  groups: readonly ConversationWorkspaceGroup[]
  doneThreads: readonly SidebarThread[]
  closedDoneThreads?: readonly SidebarThread[]
  selectedKey?: string
  revealKey?: string
  revealGroupId?: string
  revealRequest?: number
  renderRow: (thread: SidebarThread, showWorkspaceIdentity?: boolean) => ReactNode
  listRef?: Ref<HTMLDivElement>
  collapseAllTarget?: HTMLElement | null
}): React.JSX.Element {
  const workspaceGroupScale = useAppStoreKey('settings', (settings) =>
    selectConversationWorkspaceGroupScale(settings)
  )
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const ref = useComposedRefs(setScroller, listRef)
  const openContentRef = useRef<HTMLDivElement>(null)
  const savedTop = useRef<number | null>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [doneExpanded, setDoneExpanded] = useState(false)
  const doneRows = useMemo(
    () =>
      [...doneThreads, ...closedDoneThreads].sort(
        (left, right) => right.latestTimestamp - left.latestTimestamp
      ),
    [doneThreads, closedDoneThreads]
  )
  const doneCount = doneRows.length
  const hasDone = doneCount > 0
  if (!hasDone && doneExpanded) {
    setDoneExpanded(false)
  }
  const selectedGroupId =
    selectedKey === undefined
      ? undefined
      : groups.find((group) => group.threads.some((thread) => thread.paneKey === selectedKey))?.id
  const selectedInOpen = selectedGroupId !== undefined
  const selectedInDone =
    !selectedInOpen &&
    selectedKey !== undefined &&
    doneRows.some((thread) => thread.paneKey === selectedKey)
  const revealKeyInOpen =
    revealKey !== undefined &&
    groups.some((group) => group.threads.some((thread) => thread.paneKey === revealKey))
  const revealKeyInDone =
    revealKey !== undefined && doneRows.some((thread) => thread.paneKey === revealKey)
  const revealOpenGroupId = revealKeyInOpen
    ? groups.find((group) => group.threads.some((thread) => thread.paneKey === revealKey))?.id
    : revealGroupId !== undefined && groups.some((group) => group.id === revealGroupId)
      ? revealGroupId
      : revealKey === undefined && selectedInOpen
        ? selectedGroupId
        : undefined
  const revealInOpen = revealOpenGroupId !== undefined
  const revealInDone = revealKey !== undefined ? revealKeyInDone : !revealInOpen && selectedInDone
  const revealTargetKey =
    revealKey !== undefined
      ? revealKeyInOpen || revealKeyInDone
        ? revealKey
        : undefined
      : selectedKey
  const activeRowKey = revealKey ?? selectedKey
  const handledReveal = useRef<number | undefined>(revealRequest)
  const [selectionSnapshot, setSelectionSnapshot] = useState({
    key: selectedKey,
    groupId: selectedGroupId
  })
  const [revealSnapshot, setRevealSnapshot] = useState(revealRequest)
  const selectionChanged =
    selectionSnapshot.key !== selectedKey || selectionSnapshot.groupId !== selectedGroupId
  const revealChanged = revealSnapshot !== revealRequest
  if (selectionChanged || revealChanged) {
    let nextCollapsed = collapsed
    if (selectionChanged && selectedGroupId && nextCollapsed.has(selectedGroupId)) {
      const next = new Set(nextCollapsed)
      next.delete(selectedGroupId)
      nextCollapsed = next
    }
    if (
      revealChanged &&
      revealInOpen &&
      revealOpenGroupId &&
      nextCollapsed.has(revealOpenGroupId)
    ) {
      const next = new Set(nextCollapsed)
      next.delete(revealOpenGroupId)
      nextCollapsed = next
    }
    if (nextCollapsed !== collapsed) {
      setCollapsed(nextCollapsed)
    }
    if (selectionChanged) {
      setSelectionSnapshot({ key: selectedKey, groupId: selectedGroupId })
    }
    if (revealChanged) {
      setRevealSnapshot(revealRequest)
      if (revealInDone && !doneExpanded) {
        setDoneExpanded(true)
      }
    }
  }

  useLayoutEffect(() => {
    if (!scroller) {
      return
    }
    if (doneExpanded && hasDone) {
      scroller.scrollTo({ top: openContentRef.current?.offsetHeight ?? 0 })
    } else if (savedTop.current !== null) {
      scroller.scrollTo({ top: savedTop.current })
      savedTop.current = null
    }
  }, [doneExpanded, hasDone, scroller])

  useLayoutEffect(() => {
    if (revealRequest === undefined || revealRequest === handledReveal.current) {
      return
    }
    if (!revealInOpen && !revealInDone) {
      handledReveal.current = revealRequest
      return
    }
    if (!scroller) {
      return
    }
    handledReveal.current = revealRequest
    if (revealTargetKey !== undefined) {
      const row = [...scroller.querySelectorAll<HTMLElement>('[data-thread-key]')].find(
        (element) => element.dataset.threadKey === revealTargetKey
      )
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      if (revealKey !== undefined) {
        row?.focus({ preventScroll: true })
        requestAnimationFrame(() => {
          if (row?.isConnected) {
            row.focus({ preventScroll: true })
          }
        })
      }
      return
    }
    const header = [
      ...scroller.querySelectorAll<HTMLElement>('[data-workspace-group-toggle]')
    ].find((element) => element.dataset.workspaceGroupToggle === revealOpenGroupId)
    header?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    header?.focus({ preventScroll: true })
    requestAnimationFrame(() => {
      if (header?.isConnected) {
        header.focus({ preventScroll: true })
      }
    })
  }, [
    revealGroupId,
    revealInDone,
    revealInOpen,
    revealKey,
    revealOpenGroupId,
    revealRequest,
    revealTargetKey,
    scroller
  ])

  const toggle = (groupId: string): void => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(groupId)) {
        next.delete(groupId)
      } else {
        next.add(groupId)
      }
      return next
    })
  }

  const allCollapsed = groups.length > 0 && groups.every((group) => collapsed.has(group.id))
  const toggleAll = (): void => {
    setCollapsed((current) => {
      const collapse = groups.length > 0 && !groups.every((group) => current.has(group.id))
      const next = new Set(current)
      for (const group of groups) {
        if (collapse) {
          next.add(group.id)
        } else {
          next.delete(group.id)
        }
      }
      return next
    })
  }

  return (
    <div ref={ref} className="worktree-sidebar-scrollbar min-h-0 scroll-py-9 overflow-y-auto pl-1">
      {collapseAllTarget && groups.length > 0
        ? createPortal(
            <ConversationCollapseAllButton allCollapsed={allCollapsed} onToggle={toggleAll} />,
            collapseAllTarget
          )
        : null}
      <div ref={openContentRef}>
        {groups.map((group) => {
          const expanded = !collapsed.has(group.id)
          return (
            <section key={group.id} data-workspace-group={group.id} className="pb-1">
              <WorkspaceGroupHeader
                group={group}
                expanded={expanded}
                scale={workspaceGroupScale}
                onToggle={() => toggle(group.id)}
              />
              {expanded && (
                <div className="ml-3 border-l border-worktree-sidebar-border pb-0.5 pl-0.5">
                  <VirtualizedList
                    rows={group.threads}
                    getRowKey={threadKey}
                    activeRowKey={activeRowKey}
                    revealActiveRowOnKeyChangeOnly
                    scrollElement={scroller}
                    scrollPaddingEnd={DONE_HEADER_HEIGHT_PX}
                    estimateRowHeightPx={ROW_ESTIMATE_HEIGHT_PX}
                    renderRow={(thread) => renderRow(thread, false)}
                  />
                </div>
              )}
            </section>
          )
        })}
      </div>
      <div
        className={cn(
          'sticky top-0 bottom-0 z-10 pt-2',
          doneExpanded && hasDone
            ? 'bg-worktree-sidebar'
            : 'bg-linear-to-b from-transparent to-worktree-sidebar to-[0.5rem]'
        )}
      >
        <DoneHeader
          count={doneCount}
          expanded={doneExpanded && hasDone}
          onToggle={() => {
            if (!doneExpanded) {
              savedTop.current = scroller?.scrollTop ?? 0
            }
            setDoneExpanded((current) => !current)
          }}
        />
      </div>
      {doneExpanded && hasDone && (
        <VirtualizedList
          rows={doneRows}
          getRowKey={threadKey}
          activeRowKey={activeRowKey}
          revealActiveRowOnKeyChangeOnly
          scrollElement={scroller}
          scrollPaddingStart={DONE_HEADER_HEIGHT_PX}
          estimateRowHeightPx={ROW_ESTIMATE_HEIGHT_PX}
          renderRow={(thread) => renderRow(thread, true)}
        />
      )}
    </div>
  )
}
