import { useRef, type ReactNode } from 'react'
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'

export function ThreadMenu({
  disabled,
  children,
  done,
  action,
  onToggle,
  onRename,
  onDelete
}: {
  disabled?: boolean
  children: ReactNode
  done: boolean
  action: string
  onToggle?: () => void
  onRename?: () => void
  onDelete: () => void
}) {
  const t = useTranslate()
  const Icon = done ? RotateCcw : Check
  const skipMenuFocusRestoreRef = useRef(false)
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent
        onCloseAutoFocus={(event) => {
          if (!skipMenuFocusRestoreRef.current) {
            return
          }
          skipMenuFocusRestoreRef.current = false
          event.preventDefault()
        }}
      >
        {onToggle && (
          <ContextMenuItem onSelect={onToggle}>
            <Icon />
            {action}
          </ContextMenuItem>
        )}
        {onRename && (
          <ContextMenuItem
            disabled={disabled}
            onSelect={() => {
              skipMenuFocusRestoreRef.current = true
              onRename()
            }}
          >
            <Pencil />
            {t('threads.rename', 'Change Title')}
          </ContextMenuItem>
        )}
        {(onToggle || onRename) && <ContextMenuSeparator />}
        <ContextMenuItem disabled={disabled} variant="destructive" onSelect={onDelete}>
          <Trash2 />
          {t('threads.delete', 'Delete thread')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
