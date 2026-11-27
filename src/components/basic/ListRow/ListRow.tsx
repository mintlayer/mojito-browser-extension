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
  return (
    <div
      className={classes.join(' ')}
      onClick={disabled ? undefined : onClick}
      data-testid={dataTestId}
    >
      {badge}
      <div className={styles.main}>
        <div className={styles.title}>{title}</div>
        <div
          className={`${styles.caption} ${mutedCaption ? styles.muted : ''}`}
        >
          {caption}
        </div>
      </div>
      <div className={styles.side}>
        <div className={styles.amount}>{amount}</div>
        {meta ? (
          <div className={`${styles.meta} ${styles[metaTone]}`}>{meta}</div>
        ) : null}
      </div>
    </div>
  )
}

export type { Tone }
export default ListRow
