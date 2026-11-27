import { useState } from 'react'

import { Expressions } from '@Constants'
import { Password } from '@Helpers'
import { Input, SegmentBar } from '@BasicComponents'
import { StepScreen } from '@ComposedComponents'

import styles from './WalletSetup.module.css'

interface PasswordStepProps {
  total: number
  current: number
  onDone: (password: string) => void
  failure?: string
}

const TOO_WEAK =
  'Use at least 8 characters with an uppercase and a lowercase letter, a digit and a symbol.'
const NO_MATCH = 'Both passwords have to be the same.'

const PasswordStep = ({
  total,
  current,
  onDone,
  failure = '',
}: PasswordStepProps) => {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [touched, setTouched] = useState(false)

  const strongEnough = Expressions.PASSWORD.test(password)
  const matches = repeat === password
  const ready = strongEnough && matches && repeat !== ''
  const error =
    touched && !strongEnough
      ? TOO_WEAK
      : repeat !== '' && !matches
        ? NO_MATCH
        : failure

  return (
    <StepScreen
      total={total}
      current={current}
      title="Set a password"
      subtitle="At least 8 characters, mixing upper and lower case letters, digits and symbols. Mojito asks for it every time the wallet unlocks."
      actionLabel="Continue"
      actionDisabled={!ready}
      onSubmit={() => onDone(password)}
      dataTestId="password-step"
    >
      <div className={styles.field}>
        <span className={styles.label}>Password</span>
        <div className={styles.passwordInput}>
          <Input
            password
            value={password}
            placeholder="Password"
            focus
            onChangeHandle={(event) => setPassword(event.target.value)}
            onBlurHandle={() => setTouched(true)}
          />
        </div>
        <div className={styles.meter}>
          <SegmentBar
            total={Password.STRENGTH_LEVELS}
            filled={Password.passwordStrength(password)}
            label={Password.passwordStrengthLabel(password)}
          />
        </div>
      </div>
      <div className={`${styles.field} ${styles.secondField}`}>
        <span className={styles.label}>Repeat password</span>
        <div className={styles.passwordInput}>
          <Input
            password
            value={repeat}
            placeholder="Repeat password"
            onChangeHandle={(event) => setRepeat(event.target.value)}
          />
        </div>
      </div>
      <p
        className={`${styles.message} ${styles.danger}`}
        role="alert"
        data-testid="password-error"
      >
        {error}
      </p>
    </StepScreen>
  )
}

export default PasswordStep
