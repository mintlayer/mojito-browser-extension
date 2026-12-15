import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './Sheet.module.css'
import { createPortal } from 'react-dom'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

interface SheetProps {
  open: boolean
  onClose: () => void
  label?: string
  labelledBy?: string
  children: ReactNode
}

type PanelProps = Omit<SheetProps, 'open'>

const SheetPanel = ({ onClose, label, labelledBy, children }: PanelProps) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const [trigger] = useState(() => document.activeElement as HTMLElement | null)

  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const panel = panelRef.current as HTMLDivElement
    if (!panel.contains(document.activeElement)) panel.focus()

    const keepFocus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const first = items[0] ?? panel
      const last = items[items.length - 1] ?? panel
      const active = document.activeElement
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', keepFocus)
    return () => {
      document.removeEventListener('keydown', keepFocus)
      trigger?.focus()
    }
  }, [trigger])

  return (
    <div
      style={{ position: 'absolute', inset: 0, zIndex: 60 }}
      data-screen-label={label || 'Bottom sheet'}
    >
      <div
        className={styles.backdrop}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : label || 'Bottom sheet'}
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        <div className={styles.handle} />
        {children}
      </div>
    </div>
  )
}

// Bottom sheet primitive from the design system: overlay + panel + handle.
const Sheet = ({ open, ...panel }: SheetProps) => {
  if (!open) return null
  return createPortal(<SheetPanel {...panel} />, document.body)
}

export default Sheet
