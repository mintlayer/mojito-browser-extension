import { Portfolio } from '@Helpers'

import styles from './BalanceSummary.module.css'

interface BalanceSummaryProps {
  total: number | null
  change: { percent: number; value: number } | null
  hidden: boolean
}

// The mobile wallet's total: what the wallet holds, and how that moved today.
const BalanceSummary = ({ total, change, hidden }: BalanceSummaryProps) => {
  const { whole, fraction } =
    total === null
      ? { whole: Portfolio.UNKNOWN_FIGURE, fraction: '' }
      : Portfolio.splitFiat(total)
  const moved =
    change === null
      ? ''
      : hidden
        ? `${Portfolio.formatPercent(change.percent)} · ${Portfolio.MASK_WORTH}`
        : Portfolio.formatChange(change.percent, change.value)
  const tone = change === null ? 'flat' : Portfolio.toneOfChange(change.percent)
  return (
    <div
      className={styles.block}
      data-testid="balance-summary"
    >
      <div className={styles.label}>Total balance</div>
      <div
        className={styles.amount}
        data-testid="balance-amount"
      >
        {hidden ? (
          Portfolio.MASK_AMOUNT
        ) : (
          <>
            {whole}
            <span className={styles.fraction}>{fraction}</span>
          </>
        )}
      </div>
      {change !== null && (
        <div className={styles.chip}>
          <span className={styles.chipLabel}>24h</span>
          <span
            className={`${styles.change} ${styles[tone]}`}
            data-testid="balance-change"
          >
            {moved}
          </span>
        </div>
      )}
    </div>
  )
}

export default BalanceSummary
