import { useState, FormEvent, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { Button, Icon, Input, TextLink } from '@BasicComponents'

import { Wallet } from '@Helpers'
import styles from './SetPassword.module.css'

interface Account {
  id: string | number
  name: string
}

interface CheckPasswordResult {
  addresses?: unknown
  [key: string]: unknown
}

interface SetPasswordProps {
  onChangePassword?: (value: string) => void
  onSubmit?: (addresses: unknown, id: string | number, name: string) => void
  checkPassword: (
    id: string | number,
    password: string,
  ) => Promise<CheckPasswordResult>
  selectedAccount?: Account
  buttonTitle?: string
  hasPasskey?: boolean
  unlockWithPasskey?: (id: string | number) => Promise<CheckPasswordResult>
}

const SetPassword = ({
  onChangePassword,
  onSubmit,
  checkPassword,
  selectedAccount,
  buttonTitle = 'Unlock',
  hasPasskey = false,
  unlockWithPasskey,
}: SetPasswordProps) => {
  const location = useLocation()
  const navigate = useNavigate()
  const account: Account = selectedAccount
    ? selectedAccount
    : location.state.account

  const [accountPasswordValue, setAccountPasswordValue] = useState('')
  const [accountPasswordValid, setAccountPasswordValid] = useState<
    boolean | null
  >(null)
  const [accountPasswordPristinity, setAccountPasswordPristinity] =
    useState(true)
  const [accountPasswordErrorMessage, setAccountPasswordErrorMessage] =
    useState<string | null>(null)
  const [unlockingAccount, setUnlockingAccount] = useState(false)
  const passkeyFailedRef = useRef(false)

  // Passkey-first unlock: when the account has an enrolled passkey, attempt
  // the biometric unlock automatically; any failure falls back to the
  // password form (same logic, same result shape).
  const passkeyUnlock = async (
    unlock: (id: string | number) => Promise<CheckPasswordResult>,
  ) => {
    setAccountPasswordPristinity(false)
    setUnlockingAccount(true)
    try {
      const validated = await unlock(account.id)
      if (!validated || !validated.addresses) throw new Error('unlock failed')
      onSubmit && onSubmit(validated.addresses, account.id, account.name)
    } catch {
      setUnlockingAccount(false)
      passkeyFailedRef.current = true
      setAccountPasswordErrorMessage(
        'Passkey unlock failed — enter your password',
      )
    }
  }

  useEffect(() => {
    if (hasPasskey && unlockWithPasskey && !passkeyFailedRef.current) {
      passkeyFailedRef.current = true
      passkeyUnlock(unlockWithPasskey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, hasPasskey])

  const passwordFieldValidity = async () => {
    try {
      const accountData = await checkPassword(account.id, accountPasswordValue)
      return accountData
    } catch {
      return false
    }
  }

  const accountPasswordChangeHandler = (value: string) => {
    setAccountPasswordValue(value)
    onChangePassword && onChangePassword(value)
  }

  const submitHandler = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!accountPasswordValue || unlockingAccount) return
    setAccountPasswordPristinity(false)
    setUnlockingAccount(true)

    passwordFieldValidity().then((validated) => {
      if (!validated || !validated.addresses) {
        setAccountPasswordValid(false)
        setUnlockingAccount(false)
        setAccountPasswordErrorMessage('Incorrect password')
        return
      }
      onSubmit && onSubmit(validated.addresses, account.id, account.name)
    })
  }

  const notice = unlockingAccount
    ? 'Unlocking…'
    : !accountPasswordPristinity && accountPasswordErrorMessage
      ? accountPasswordErrorMessage
      : ''

  return (
    <form
      className={styles.lock}
      onSubmit={submitHandler}
      data-testid="lock-screen"
    >
      <h1 className={styles.wordmark}>Mojito</h1>
      <p className={styles.accountName}>{Wallet.walletName(account)}</p>
      <p
        className={`${styles.notice} ${
          unlockingAccount ? '' : styles.noticeBad
        }`}
        role="status"
        aria-live="polite"
        data-testid="lock-notice"
      >
        {notice}
      </p>

      <div className={styles.gap} />

      <div className={styles.passwordBlock}>
        <Input
          password
          value={accountPasswordValue}
          onChangeHandle={(e: { target: { value: string } }) =>
            accountPasswordChangeHandler(e.target.value)
          }
          placeholder="Password"
          validity={accountPasswordValid === false ? 'invalid' : null}
          focus
        />
        <Button
          buttonType="submit"
          onClickHandle={submitHandler}
          disabled={!accountPasswordValue || unlockingAccount}
          extraStyleClasses={[styles.unlock]}
          dataTestId="login-password-submit"
        >
          {buttonTitle}
        </Button>
      </div>

      {hasPasskey && unlockWithPasskey && (
        <Button
          alternate
          onClickHandle={() => passkeyUnlock(unlockWithPasskey)}
          disabled={unlockingAccount}
          extraStyleClasses={[styles.sensor]}
          dataTestId="passkey-unlock-retry"
        >
          Use passkey
          <Icon
            name="fingerprint"
            size={17}
            stroke={1.8}
          />
        </Button>
      )}

      <TextLink
        label="Forgot password? Restore wallet"
        onClick={() => navigate('/restore-account')}
        dataTestId="lock-restore"
      />
    </form>
  )
}

export default SetPassword
