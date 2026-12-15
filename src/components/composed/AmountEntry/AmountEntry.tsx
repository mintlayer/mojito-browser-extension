import { ReactNode, useId } from 'react'

import { Icon } from '@BasicComponents'
import { Send } from '@Helpers'

import FeeNotice from '../FeeNotice/FeeNotice'
import styles from './AmountEntry.module.css'

interface AmountEntryProps {
  value: string
  unit: string
  decimals: number
  onChange: (value: string) => void
  testIdPrefix: string
  equivalent?: string | null
  flipTo?: string
  onFlip?: () => void
  available: string
  onMax: () => void
  maxDisabled?: boolean
  fee: string
  notice: string
  children?: ReactNode
}

const sizesToContent = () =>
  Boolean(window.CSS?.supports?.('field-sizing', 'content'))

const AmountEntry = ({
  value,
  unit,
  decimals,
  onChange,
  testIdPrefix,
  equivalent = null,
  flipTo,
  onFlip,
  available,
  onMax,
  maxDisabled = false,
  fee,
  notice,
  children,
}: AmountEntryProps) => {
  const noticeId = useId()
  return (
    <>
      <div className={styles.amountBox}>
        <input
          className={styles.amountInput}
          value={value}
          onChange={(event) =>
            onChange(Send.cleanAmount(event.target.value, decimals))
          }
          placeholder="0"
          style={
            sizesToContent()
              ? undefined
              : { width: `${Math.max(1, value.length)}ch` }
          }
          inputMode="decimal"
          aria-label="Amount"
          aria-invalid={Boolean(notice)}
          aria-describedby={notice ? noticeId : undefined}
          autoFocus
          data-testid={`${testIdPrefix}-amount`}
        />
        <span className={styles.amountUnit}>{unit}</span>
      </div>

      {equivalent && onFlip && (
        <button
          type="button"
          className={styles.flip}
          onClick={onFlip}
          aria-label={`${equivalent}. Switch to ${flipTo}`}
          data-testid={`${testIdPrefix}-flip`}
        >
          {equivalent}
          <Icon
            name="swap_vertical"
            size={14}
            stroke={2}
          />
        </button>
      )}

      <div className={styles.available}>
        <span>Available {available}</span>
        <button
          type="button"
          className={styles.max}
          onClick={onMax}
          disabled={maxDisabled}
          data-testid={`${testIdPrefix}-max`}
        >
          MAX
        </button>
      </div>

      {children}

      <FeeNotice
        fee={fee}
        notice={notice}
        feeTestId={`${testIdPrefix}-fee`}
        noticeTestId={`${testIdPrefix}-amount-error`}
        noticeId={noticeId}
        centered
      />
    </>
  )
}

export default AmountEntry
