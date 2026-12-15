import { useState } from 'react'

import { AppInfo } from '@Constants'
import { Chip } from '@BasicComponents'
import { SecurityNote, StepScreen } from '@ComposedComponents'

import styles from './WalletSetup.module.css'

interface NameStepProps {
  total: number
  current: number
  initialName?: string
  onDone: (name: string) => void
}

const DEFAULT_NAME = 'Main wallet'
const PRESETS = [DEFAULT_NAME, 'Savings', 'Trading']
const NAME_LIMIT = 24
const MIN_NAME_LENGTH = 4

const NameStep = ({
  total,
  current,
  initialName = DEFAULT_NAME,
  onDone,
}: NameStepProps) => {
  const [name, setName] = useState(initialName)
  const [touched, setTouched] = useState(false)
  const valid = name.trim().length >= MIN_NAME_LENGTH

  return (
    <StepScreen
      total={total}
      current={current}
      title="Name this wallet"
      subtitle="Only you see it — it helps when you hold several wallets."
      actionLabel="Continue"
      actionDisabled={!valid}
      onSubmit={() => onDone(name.trim())}
      dataTestId="name-step"
    >
      <label className={styles.field}>
        <span className={styles.label}>Wallet name</span>
        <input
          className={styles.textInput}
          type="text"
          value={name}
          placeholder={DEFAULT_NAME}
          maxLength={NAME_LIMIT}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          onChange={(event) => setName(event.target.value)}
          onBlur={() => setTouched(true)}
          data-testid="wallet-name-input"
        />
      </label>
      <div className={styles.presets}>
        {PRESETS.map((preset) => (
          <Chip
            key={preset}
            label={preset}
            compact
            onClick={() => setName(preset)}
            dataTestId="wallet-name-preset"
          />
        ))}
      </div>
      <p
        className={`${styles.message} ${styles.danger}`}
        role="alert"
      >
        {touched && !valid ? AppInfo.WALLET_NAME_ERROR : ''}
      </p>
      <div className={styles.note}>
        <SecurityNote text="Names stay on this device and never touch the network." />
      </div>
    </StepScreen>
  )
}

export default NameStep
