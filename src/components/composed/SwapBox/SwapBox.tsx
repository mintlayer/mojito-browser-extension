import type { TokenBadgeSpec } from '../../basic/TokenBadge/TokenBadge'
import SwapTokenChip from './SwapTokenChip'

import styles from './SwapBox.module.css'

interface SwapBoxToken {
  badge: TokenBadgeSpec
  name: string
  unlisted: boolean
}

interface SwapBoxProps {
  label: string
  note?: string
  onMax?: () => void
  maxDisabled?: boolean
  value: string
  onChange?: (text: string) => void
  token: SwapBoxToken
  onPickToken: () => void
  testIdPrefix: string
}

const LONG = 8
const LONGER = 11

const sizeOf = (value: string) => {
  if (value.length > LONGER) return styles.smaller
  if (value.length > LONG) return styles.smallish
  return ''
}

const SwapBox = ({
  label,
  note = '',
  onMax,
  maxDisabled = false,
  value,
  onChange,
  token,
  onPickToken,
  testIdPrefix,
}: SwapBoxProps) => (
  <div
    className={onChange ? `${styles.box} ${styles.pay}` : styles.box}
    data-testid={`${testIdPrefix}-box`}
  >
    <div className={styles.top}>
      <span>{label}</span>
      <span className={styles.aside}>
        <span data-testid={`${testIdPrefix}-note`}>{note}</span>
        {onMax && (
          <button
            type="button"
            className={styles.max}
            onClick={onMax}
            disabled={maxDisabled}
            data-testid={`${testIdPrefix}-max`}
          >
            Max
          </button>
        )}
      </span>
    </div>
    <div className={styles.mid}>
      {onChange ? (
        <input
          className={`${styles.amount} ${sizeOf(value)}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="decimal"
          placeholder="0"
          autoComplete="off"
          aria-label={label}
          data-testid={`${testIdPrefix}-amount`}
        />
      ) : (
        <output
          className={`${styles.amount} ${styles.output} ${sizeOf(value)} ${
            value === '0' ? styles.zero : ''
          }`}
          aria-label={label}
          data-testid={`${testIdPrefix}-amount`}
        >
          {value}
        </output>
      )}
      <SwapTokenChip
        {...token}
        onClick={onPickToken}
        dataTestId={`${testIdPrefix}-token`}
      />
    </div>
  </div>
)

export type { SwapBoxToken }
export default SwapBox
