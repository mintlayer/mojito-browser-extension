import { ReactNode, useId } from 'react'
import styles from './BeSheet.module.css'
import Sheet from '../../basic/Sheet/Sheet'

interface BeSheetProps {
  open: boolean
  onClose: () => void
  title?: string
  label?: string
  children: ReactNode
}

// Titled, scrollable bottom sheet (design system). Composes the Sheet basic.
const BeSheet = ({ open, onClose, title, label, children }: BeSheetProps) => {
  const titleId = useId()
  if (!open) return null
  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={label || title || 'Sheet'}
      labelledBy={title ? titleId : undefined}
    >
      {title && (
        <h2
          className={styles.title}
          id={titleId}
        >
          {title}
        </h2>
      )}
      <div className={styles.scroll}>{children}</div>
    </Sheet>
  )
}

export default BeSheet
