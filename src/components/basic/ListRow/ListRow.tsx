import { ReactNode } from 'react'

import styles from './ListRow.module.css'

type Tone = 'up' | 'down' | 'flat' | 'pending'

interface ListRowProps {
  badge: ReactNode
  title: ReactNode
  caption: ReactNode
  amount: ReactNode
  meta?: ReactNode
  metaTone?: Tone
  mutedCaption?: boolean
  disabled?: boolean
  onClick?: () => void
  dataTestId?: string
}

// The mobile wallet's row: one holding, or one movement.
const ListRow = ({
  badge,
  title,
  caption,
  amount,
  meta,
  metaTone = 'flat',
  mutedCaption = false,
  disabled = false,
  onClick,
  dataTestId,
}: ListRowProps) => {
  const classes = [styles.row]
  if (onClick && !disabled) classes.push(styles.pressable)
  if (disabled) classes.push(styles.disabled)
  const content = (
    <>
      {badge}
      <span className={styles.main}>
        <span className={styles.title}>{title}</span>
        <span
          className={`${styles.caption} ${mutedCaption ? styles.muted : ''}`}
        >
          {caption}
        </span>
      </span>
      <span className={styles.side}>
        <span className={styles.amount}>{amount}</span>
        {meta ? (
          <span className={`${styles.meta} ${styles[metaTone]}`}>{meta}</span>
        ) : null}
      </span>
    </>
  )
  if (onClick) {
    return (
      <button
        type="button"
        className={classes.join(' ')}
        onClick={onClick}
        disabled={disabled}
        data-testid={dataTestId}
      >
        {content}
      </button>
    )
  }
  return (
    <div
      className={classes.join(' ')}
      data-testid={dataTestId}
    >
      {content}
    </div>
  )
}

export type { Tone }
export default ListRow
