import { useContext, useEffect, useState } from 'react'

import { Button, Switch } from '@BasicComponents'
import { BeSheet, SettingsRow, TextField } from '@ComposedComponents'
import { Account } from '@Entities'
import { AccountContext } from '@Contexts'
import * as Passkey from '../../../../services/Crypto/Passkey/Passkey'

import styles from './SettingsPasskey.module.css'

/**
 * Passkey unlock enrollment (Chromium with a platform authenticator only).
 * The passkey wraps the account password: unlocking or confirming a
 * transaction can then be done with the device biometrics instead of
 * typing the password. The password remains the fallback everywhere.
 */
// Map enrollment/unlock rejections to user-facing text. unlockAccount
// rejects a PLAIN OBJECT ({ name: '', error }) — it has no .message, so a
// wrong password would otherwise surface as the generic fallback.
const friendlyError = (e: unknown): string => {
  if (!e) return 'Something went wrong. Please try again.'
  // Unlock-shaped rejection: the typed password failed to unlock the
  // account (by far the most common enrollment failure).
  if (
    typeof e === 'object' &&
    !('message' in e && (e as { message?: string }).message) &&
    'error' in e &&
    typeof (e as { error?: unknown }).error === 'string'
  ) {
    return 'Incorrect password. Please try again.'
  }
  const error = e as { message?: string; name?: string }
  const mapped: Record<string, string> = {
    PASSKEY_UNSUPPORTED:
      'This device or browser does not support passkey unlock.',
    PRF_NOT_SUPPORTED:
      'This authenticator does not support the passkey unlock (PRF) feature.',
    PASSKEY_BLOB_INVALID:
      'Stored passkey data is invalid. Remove the passkey and set it up again.',
  }
  if (error.message) {
    if (mapped[error.message]) return mapped[error.message]
    if (error.name === 'NotAllowedError') {
      return 'The passkey prompt was cancelled or not allowed. Please try again.'
    }
    if (error.name === 'InvalidStateError') {
      return 'This device already has a passkey registered for the wallet.'
    }
    return error.message
  }
  return 'Something went wrong. Please try again.'
}

const SettingsPasskey = () => {
  const { accountID } = useContext(AccountContext)
  const [supported, setSupported] = useState<boolean | null>(null)
  const [enrolled, setEnrolled] = useState(false)
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    Passkey.isSupported()
      .then(setSupported)
      .catch(() => setSupported(false))
  }, [])

  const refreshEnrolled = () => {
    if (!accountID) return
    Account.getPasskeyBlob(accountID).then((blob) => setEnrolled(Boolean(blob)))
  }

  useEffect(() => {
    if (supported) refreshEnrolled()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountID, supported])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      setPassword('')
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const enableHandle = () =>
    run(async () => {
      await Account.enrollPasskey(accountID, password)
      setMessage('Passkey unlock enabled.')
      refreshEnrolled()
    })

  const removeHandle = () =>
    run(async () => {
      await Account.removePasskey(accountID, password)
      setMessage('Passkey unlock removed.')
      refreshEnrolled()
    })

  if (supported === null) return null
  if (!supported) return null

  const openSheet = () => {
    setPassword('')
    setError('')
    setMessage('')
    setOpen(true)
  }

  return (
    <div
      className={styles.wrapper}
      data-testid="settings-passkey"
    >
      <SettingsRow
        icon="fingerprint"
        title="Unlock with passkey"
        subtitle="Password stays as a fallback"
        trailing={
          <Switch
            label="Unlock with passkey"
            checked={enrolled}
            disabled={busy}
            onChange={openSheet}
          />
        }
      />
      <BeSheet
        open={open}
        onClose={() => setOpen(false)}
        title={enrolled ? 'Turn off passkey unlock' : 'Turn on passkey unlock'}
      >
        <div className={styles.section}>
          <p className={styles.description}>
            Unlock the wallet and confirm transactions with this device&apos;s
            biometrics or screen lock, instead of typing the password. The
            password keeps working as a fallback.
          </p>

          <p
            className={styles.status}
            data-testid="passkey-status"
          >
            {enrolled
              ? 'Passkey unlock is enabled.'
              : 'Passkey unlock is not set up for this account.'}
          </p>
          <TextField
            label="Password"
            password
            value={password}
            onChangeHandle={setPassword}
          />
          <Button
            alternate={enrolled}
            extraStyleClasses={[styles.action]}
            onClickHandle={enrolled ? removeHandle : enableHandle}
            disabled={busy || !password}
          >
            {enrolled ? 'Remove passkey' : 'Enable passkey unlock'}
          </Button>

          {error && (
            <p
              className={styles.error}
              data-testid="passkey-error"
            >
              {error}
            </p>
          )}
          {message && (
            <p
              className={styles.message}
              data-testid="passkey-message"
            >
              {message}
            </p>
          )}
        </div>
      </BeSheet>
    </div>
  )
}

export default SettingsPasskey
