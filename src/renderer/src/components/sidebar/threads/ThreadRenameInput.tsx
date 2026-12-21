import { useEffect, useRef, type CSSProperties } from 'react'
import { Input } from '@/components/ui/input'
import { isImeCompositionKeyDown } from '@/lib/text-input/ime/ime-composition-keyboard-event'

const THREAD_RENAME_INPUT_STYLE: CSSProperties = { font: 'inherit' }

export function ThreadRenameInput({
  value,
  ariaLabel,
  onChange,
  onCommit,
  onCancel
}: {
  value: string
  ariaLabel: string
  onChange: (value: string) => void
  onCommit: () => void
  onCancel: () => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const settled = useRef(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  const commit = (): void => {
    if (settled.current) {
      return
    }
    settled.current = true
    onCommit()
  }
  const cancel = (): void => {
    if (settled.current) {
      return
    }
    settled.current = true
    onCancel()
  }
  return (
    <Input
      ref={inputRef}
      surface="inline"
      data-thread-rename-input="true"
      aria-label={ariaLabel}
      value={value}
      spellCheck={false}
      className="pointer-events-auto min-w-0 flex-1"
      style={THREAD_RENAME_INPUT_STYLE}
      onChange={(event) => onChange(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (isImeCompositionKeyDown(event)) {
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          cancel()
        }
      }}
    />
  )
}
