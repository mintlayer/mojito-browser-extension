import { useContext, useState } from 'react'

import { Button } from '@BasicComponents'
import { TextField } from '@ComposedComponents'
import { AccountContext } from '@Contexts'
import styles from '../SettingsPasskey/SettingsPasskey.module.css'

const SettingsRecoveryVerification = () => {
  const {
    accountID,
    recoveryPhraseVerified,
    recoveryPhraseVerifiedAccountID,
    verifyRecoveryPhrase,
  } = useContext(AccountContext)
  const [password, setPassword] = useState('')
  const [phrase, setPhrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const submit = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await verifyRecoveryPhrase(password, phrase)
      setMessage('Recovery phrase verified. Receiving is now available.')
    } catch {
      // Keep the response indistinguishable for wrong password and phrase.
      setError('Verification failed. Check your entries and try again.')
    } finally {
      setPassword('')
      setPhrase('')
      setBusy(false)
    }
  }

  const verified =
    recoveryPhraseVerified === true &&
    recoveryPhraseVerifiedAccountID === accountID

  return (
    <div
      data-testid="settings-recovery-verification"
      className={styles.section}
    >
      <p className={styles.description}>
        {verified
          ? 'Your recovery phrase has been verified for this wallet.'
          : 'To enable receiving, verify your recovery phrase using your wallet password and the complete phrase.'}
      </p>
      {!verified && (
        <>
          <TextField
            label="Wallet password"
            password
            value={password}
            onChangeHandle={setPassword}
          />
          <TextField
            label="Full recovery phrase"
            password
            value={phrase}
            onChangeHandle={setPhrase}
          />
          <div className={styles.row}>
            <Button
              onClickHandle={submit}
              disabled={busy || !accountID || !password || !phrase}
            >
              Verify recovery phrase
            </Button>
          </div>
        </>
      )}
      {error && (
        <p
          className={styles.error}
          role="alert"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          className={styles.message}
          role="status"
        >
          {message}
        </p>
      )}
    </div>
  )
}

export default SettingsRecoveryVerification
