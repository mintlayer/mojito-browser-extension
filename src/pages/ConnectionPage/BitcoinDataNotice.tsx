import { Switch } from '@BasicComponents'

import styles from './BitcoinDataNotice.module.css'

interface BitcoinDataNoticeProps {
  provideBitcoinData: boolean
  onToggle: (value: boolean) => void
}

const BitcoinDataNotice = ({
  provideBitcoinData,
  onToggle,
}: BitcoinDataNoticeProps) => (
  <div
    className={styles.card}
    data-testid="bitcoin-data"
  >
    <div className={styles.row}>
      <div className={styles.text}>
        <span className={styles.title}>Provide Bitcoin data</span>
        <span className={styles.caption}>
          Your Bitcoin addresses and their public keys. Needed for HTLC atomic
          swaps.
        </span>
      </div>
      <Switch
        label="Provide Bitcoin data"
        checked={provideBitcoinData}
        onChange={onToggle}
      />
    </div>
  </div>
)

export default BitcoinDataNotice
