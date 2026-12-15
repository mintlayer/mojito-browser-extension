import { Button, FillBar, TokenBadge } from '@BasicComponents'
import type { TokenBadgeSpec } from '../../basic/TokenBadge/TokenBadge'
import BeSheet from '../BeSheet/BeSheet'
import DetailCard from '../DetailCard/DetailCard'
import type { DetailRowSpec } from '../DetailCard/DetailCard'
import SecurityNote from '../SecurityNote/SecurityNote'

import styles from './OrderSheet.module.css'

const UNLISTED_WARNING =
  'This token is not in the Mintlayer token list. Anyone can issue a token — check the token ID with the project before you swap.'

interface OrderSheetSide {
  badge: TokenBadgeSpec
  name: string
}

interface OrderSheetProps {
  onClose: () => void
  pay: OrderSheetSide
  get: OrderSheetSide
  id: string
  rate: string
  inverse: string
  percentLeft: number
  left: string
  unlisted: boolean
  rows: DetailRowSpec[]
  raw: string
  onCopy: () => void
  useLabel: string
  useDisabled: boolean
  onUse: () => void
}

const OrderSheet = ({
  onClose,
  pay,
  get,
  id,
  rate,
  inverse,
  percentLeft,
  left,
  unlisted,
  rows,
  raw,
  onCopy,
  useLabel,
  useDisabled,
  onUse,
}: OrderSheetProps) => (
  <BeSheet
    open
    onClose={onClose}
    label="Order details"
  >
    <div
      className={styles.sheet}
      data-testid="order-sheet"
    >
      <div className={styles.head}>
        <span className={styles.pair}>
          <TokenBadge {...get.badge} />
          <span className={styles.second}>
            <TokenBadge {...pay.badge} />
          </span>
        </span>
        <span className={styles.headText}>
          <span className={styles.title}>
            {get.name} for {pay.name}
          </span>
          <span className={styles.id}>{id}</span>
        </span>
      </div>

      <div className={styles.price}>
        <p>
          <b>{rate}</b> {get.name} per {pay.name}
        </p>
        <p className={styles.inverse}>{inverse}</p>
      </div>

      <div className={styles.fill}>
        <p className={styles.fillText}>
          <span>Filled {100 - percentLeft}%</span>
          <span>{left}</span>
        </p>
        <FillBar percent={percentLeft} />
      </div>

      {unlisted && (
        <SecurityNote
          icon="warning"
          text={UNLISTED_WARNING}
        />
      )}

      <DetailCard
        rows={rows}
        dataTestId="order-sheet-details"
      />

      <details className={styles.raw}>
        <summary>Raw API response</summary>
        <pre>{raw}</pre>
      </details>

      <div className={styles.actions}>
        <Button
          alternate
          onClickHandle={onCopy}
          extraStyleClasses={[styles.action]}
          dataTestId="order-sheet-copy"
        >
          Copy ID
        </Button>
        <Button
          onClickHandle={onUse}
          disabled={useDisabled}
          extraStyleClasses={[styles.action]}
          dataTestId="order-sheet-use"
        >
          {useLabel}
        </Button>
      </div>
    </div>
  </BeSheet>
)

export type { OrderSheetSide }
export default OrderSheet
