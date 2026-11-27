import { ReactNode } from 'react'

import { Button, Icon, SuccessTile } from '@BasicComponents'

import styles from './WalletReady.module.css'

interface WalletReadyProps {
  title: string
  message: string
  note?: ReactNode
  actionLabel?: string
  onOpen: () => void
}

const WalletReady = ({
  title,
  message,
  note,
  actionLabel = 'Open wallet',
  onOpen,
}: WalletReadyProps) => (
  <div
    className={styles.screen}
    data-testid="wallet-ready"
  >
    <div className={styles.body}>
      <SuccessTile />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.message}>{message}</p>
      {note && <div className={styles.note}>{note}</div>}
    </div>
    <div className={styles.footer}>
      <Button
        onClickHandle={onOpen}
        extraStyleClasses={[styles.open]}
        dataTestId="wallet-ready-open"
        autoFocus
      >
        {actionLabel}
        <Icon
          name="arrow_up_right"
          size={17}
          stroke={2.2}
        />
      </Button>
    </div>
  </div>
)

export default WalletReady
