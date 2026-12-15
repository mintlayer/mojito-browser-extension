import { ChangeEvent } from 'react'

import { Icon, Input, TextLink } from '@BasicComponents'

import styles from './ConfirmCredential.module.css'

interface ConfirmCredentialProps {
  passkey: boolean
  password: string
  onPasswordChange: (value: string) => void
  onUsePassword: () => void
  invalid?: boolean
}

const confirmTitle = (passkey: boolean) =>
  passkey ? 'Confirm with this device' : 'Confirm with your password'

const ConfirmCredential = ({
  passkey,
  password,
  onPasswordChange,
  onUsePassword,
  invalid = false,
}: ConfirmCredentialProps) =>
  passkey ? (
    <div className={styles.passkey}>
      <span className={styles.tile}>
        <Icon
          name="fingerprint"
          size={28}
          stroke={1.8}
          color="var(--mo-accent)"
        />
      </span>
      <p
        className={styles.hint}
        data-testid="passkey-hint"
      >
        Use biometrics or your screen lock.
      </p>
      <TextLink
        label="Use password instead"
        onClick={onUsePassword}
        dataTestId="use-password"
      />
    </div>
  ) : (
    <Input
      password
      value={password}
      onChangeHandle={(event: ChangeEvent<HTMLInputElement>) =>
        onPasswordChange(event.target.value)
      }
      placeholder="Enter your password"
      validity={invalid ? 'invalid' : null}
      focus
    />
  )

export { confirmTitle }
export default ConfirmCredential
