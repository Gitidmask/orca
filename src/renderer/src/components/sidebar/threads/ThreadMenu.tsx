import type { ReactNode } from 'react'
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
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        {onToggle && (
          <ContextMenuItem onSelect={onToggle}>
            <Icon />
            {action}
          </ContextMenuItem>
        )}
        {onRename && (
          <ContextMenuItem disabled={disabled} onSelect={onRename}>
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
