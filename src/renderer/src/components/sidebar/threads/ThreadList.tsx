import { useThreadOrder } from './use-thread-order'
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { useComposedRefs } from 'radix-ui/internal'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import { DoneHeader } from './ThreadCard'
import type { SidebarThread } from './thread-history'
import { cn } from '@/lib/class-names'

const DONE_HEADER_HEIGHT_PX = 36 // h-7 plus pt-2
const threadKey = (thread: SidebarThread | string) =>
  typeof thread === 'string' ? thread : thread.paneKey

export function ThreadList({
  threads,
  doneThreads,
  closed,
  selectedKey,
  revealKey,
  revealRequest,
  renderRow,
  listRef
}: {
  threads: readonly SidebarThread[]
  doneThreads: readonly SidebarThread[]
  closed?: { threads: readonly SidebarThread[]; doneThreads: readonly SidebarThread[] }
  selectedKey?: string
  revealKey?: string
  revealRequest?: number
  renderRow: (thread: SidebarThread) => ReactNode
  listRef?: Ref<HTMLDivElement>
}) {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const ref = useComposedRefs(setScroller, listRef)
  const active = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [previousRevealRequest, setPreviousRevealRequest] = useState(revealRequest)
  const savedTop = useRef<number | null>(null)
  const handledReveal = useRef<number | undefined>(revealRequest)
  const count = doneThreads.length + (closed?.doneThreads.length ?? 0)
  const hasDone = count > 0
  const revealTargetKey = revealKey ?? selectedKey
  const revealInOpen =
    revealTargetKey !== undefined &&
    (threads.some((thread) => thread.paneKey === revealTargetKey) ||
      Boolean(closed?.threads.some((thread) => thread.paneKey === revealTargetKey)))
  const revealInDone =
    revealTargetKey !== undefined &&
    (doneThreads.some((thread) => thread.paneKey === revealTargetKey) ||
      Boolean(closed?.doneThreads.some((thread) => thread.paneKey === revealTargetKey)))
  const openOrder = useThreadOrder(threads, closed?.threads)
  const doneOrder = useThreadOrder(
    expanded ? doneThreads : [],
    expanded ? closed?.doneThreads : undefined
  )
  if (!hasDone && expanded) {
    setExpanded(false)
  }
  if (revealRequest !== previousRevealRequest) {
    setPreviousRevealRequest(revealRequest)
    if (revealInDone && hasDone && !expanded) {
      setExpanded(true)
    }
  }
  useLayoutEffect(() => {
    if (!scroller || !active.current) {
      return
    }
    if (expanded && hasDone) {
      scroller.scrollTo({ top: active.current.offsetHeight })
    } else if (savedTop.current !== null) {
      scroller.scrollTo({ top: savedTop.current })
      savedTop.current = null
    }
  }, [expanded, hasDone, scroller])
  useLayoutEffect(() => {
    if (revealRequest === undefined || revealRequest === handledReveal.current) {
      return
    }
    if (revealTargetKey === undefined || (!revealInOpen && !revealInDone)) {
      handledReveal.current = revealRequest
      return
    }
    if (!scroller || (revealInDone && !expanded)) {
      return
    }
    handledReveal.current = revealRequest
    const target =
      revealKey !== undefined
        ? [...scroller.querySelectorAll<HTMLElement>('[data-thread-key]')].find(
            (element) => element.dataset.threadKey === revealKey
          )
        : scroller.querySelector<HTMLElement>('[data-current]')
    target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    if (revealKey !== undefined) {
      target?.focus({ preventScroll: true })
      requestAnimationFrame(() => {
        if (target?.isConnected) {
          target.focus({ preventScroll: true })
        }
      })
    }
  }, [expanded, revealInDone, revealInOpen, revealKey, revealRequest, revealTargetKey, scroller])

  const list = ({ rows, current }: ReturnType<typeof useThreadOrder>, done = false) => (
    <VirtualizedList
      rows={rows}
      getRowKey={threadKey}
      activeRowKey={revealTargetKey}
      revealActiveRowOnKeyChangeOnly
      scrollElement={scroller}
      scrollPaddingStart={done ? DONE_HEADER_HEIGHT_PX : 0}
      scrollPaddingEnd={done ? 0 : DONE_HEADER_HEIGHT_PX}
      estimateRowHeightPx={50}
      renderRow={(row) => {
        const thread = typeof row === 'string' ? current.get(row) : row
        return thread ? renderRow(thread) : null
      }}
    />
  )
  return (
    <div ref={ref} className="worktree-sidebar-scrollbar min-h-0 scroll-py-9 overflow-y-auto pl-1">
      <div ref={active}>{list(openOrder)}</div>
      <div
        className={cn(
          'sticky top-0 bottom-0 z-10 pt-2',
          expanded && hasDone
            ? 'bg-worktree-sidebar'
            : 'bg-linear-to-b from-transparent to-worktree-sidebar to-[0.5rem]'
        )}
      >
        <DoneHeader
          count={count}
          expanded={expanded && hasDone}
          onToggle={() => {
            if (!expanded) {
              savedTop.current = scroller?.scrollTop ?? 0
            }
            setExpanded(!expanded)
          }}
        />
      </div>
      {expanded && hasDone && list(doneOrder, true)}
    </div>
  )
}
