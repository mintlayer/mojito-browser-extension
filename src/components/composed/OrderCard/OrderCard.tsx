import { KeyboardEvent, MouseEvent } from 'react'

import { FillBar, Icon, Tag } from '@BasicComponents'

import styles from './OrderCard.module.css'

interface OrderCardProps {
  rate: string
  pay: string
  get: string
  best: boolean
  unlisted: boolean
  available: string
  percent: number
  takes: string
  id: string
  selected: boolean
  tooSmall?: string
  onSelect: () => void
  onInfo: () => void
}

const OrderCard = ({
  rate,
  pay,
  get,
  best,
  unlisted,
  available,
  percent,
  takes,
  id,
  selected,
  tooSmall,
  onSelect,
  onInfo,
}: OrderCardProps) => {
  const classes = [
    styles.card,
    selected ? styles.selected : '',
    tooSmall ? styles.tooSmall : '',
  ].join(' ')

  const choose = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect()
  }

  const showInfo = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    onInfo()
  }

  return (
    <div
      className={classes}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={choose}
      data-testid="order-card"
    >
      <span className={styles.radio} />
      <div className={styles.main}>
        <p className={`${styles.rate} ${styles.dim}`}>
          <b>{rate}</b> {get} <i>per {pay}</i>
          {best && <Tag c="accent">Best</Tag>}
          {unlisted && <Tag c="warn">Unlisted</Tag>}
        </p>
        <p className={`${styles.stats} ${styles.dim}`}>
          <span>
            {available} {get} available
          </span>
          <span>{percent}% left</span>
        </p>
        <div className={styles.dim}>
          <FillBar percent={percent} />
        </div>
        {tooSmall ? (
          <p className={`${styles.stats} ${styles.bad}`}>{tooSmall}</p>
        ) : (
          <p className={styles.stats}>
            <span>
              Takes up to {takes} {pay}
            </span>
            <span className={styles.id}>{id}</span>
          </p>
        )}
      </div>
      <button
        type="button"
        className={styles.info}
        onClick={showInfo}
        aria-label="Order details"
        data-testid="order-card-info"
      >
        <Icon
          name="info"
          size={18}
        />
      </button>
    </div>
  )
}

export default OrderCard
