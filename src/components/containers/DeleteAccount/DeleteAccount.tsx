import { FormEvent, useContext, useState } from 'react'
import { useNavigate } from 'react-router'

import { Button, Icon, Input, KV, Sheet } from '@BasicComponents'
import { SecurityNote } from '@ComposedComponents'
import { Account } from '@Entities'
import { AccountContext, MintlayerContext } from '@Contexts'
import { Wallet } from '@Helpers'

import AcknowledgeRow from './AcknowledgeRow'

import styles from './DeleteAccount.module.css'

const SEED_SAVED = 'I have saved the recovery phrase of this wallet'
const IRREVERSIBLE = 'I understand this cannot be undone'
const WRONG_PASSWORD = 'Incorrect password'
const DELETE_FAILED =
  'Something went wrong while deleting your wallet. Please try again.'

const DeleteAccount = () => {
  const [step, setStep] = useState<'confirm' | 'password'>('confirm')
  const [seedSaved, setSeedSaved] = useState(false)
  const [understandIrreversible, setUnderstandIrreversible] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const {
    logout,
    verifyAccountsExistence,
    deletingAccount,
    setRemoveAccountPopupOpen,
  } = useContext(AccountContext)
  const { setAllDataFetching } = useContext(MintlayerContext)
  const navigate = useNavigate()
  const name = Wallet.walletName(deletingAccount)

  const close = () => {
    if (!busy) setRemoveAccountPopupOpen(false)
  }

  const backToConfirm = () => {
    setPassword('')
    setError('')
    setStep('confirm')
  }

  const deleteAccount = async () => {
    try {
      await Account.deleteAccount(deletingAccount.id)
    } catch (e) {
      // The wallet still exists: the session stays unlocked and its grants
      // keep answering, so revocation must NOT fire for a delete that never
      // happened.
      console.error(e)
      setError(DELETE_FAILED)
      setBusy(false)
      return
    }
    // SECURITY: logout is what revokes the dApp connection grants (see
    // AccountProvider.logout). It must fire the moment the wallet data is
    // gone — BEFORE anything that can fail or that the page teardown can
    // interrupt — so a completed delete can never leave the grants alive.
    // The mirror stamp inside logout lands before the notify, so even a
    // lost message is swept at the worker's next boot.
    logout()
    // Cosmetic accounts refresh only, best-effort: its failure must never
    // strand the user on the now-dead password screen or read as a delete
    // failure — the revocation already fired above.
    try {
      await verifyAccountsExistence()
    } catch (e) {
      console.error(e)
    }
    navigate('/')
    setAllDataFetching(false)
    setRemoveAccountPopupOpen(false)
  }

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError('')
    let valid
    try {
      valid = await Account.checkPasswordValidity(deletingAccount.id, password)
    } catch (e) {
      console.error(e)
      setError(DELETE_FAILED)
      setBusy(false)
      return
    }
    if (!valid) {
      setError(WRONG_PASSWORD)
      setBusy(false)
      return
    }
    await deleteAccount()
  }

  return (
    <Sheet
      open
      onClose={close}
      label="Delete wallet"
    >
      <div
        className={styles.sheet}
        data-testid="delete-wallet-sheet"
      >
        {step === 'confirm' ? (
          <>
            <div className={styles.head}>
              <span className={styles.tile}>
                <Icon
                  name="trash"
                  size={22}
                  color="var(--mo-accent)"
                />
              </span>
              <h2 className={styles.title}>Delete this wallet?</h2>
            </div>
            <p className={styles.lead}>
              Mojito removes it from this device. Its coins stay on the chain,
              and only its recovery phrase reaches them again.
            </p>
            <div className={styles.card}>
              <KV rows={[['Wallet', name]]} />
            </div>
            <p className={styles.warning}>
              A wallet whose recovery phrase you do not have cannot be opened
              again.
            </p>
            <div className={styles.note}>
              <SecurityNote
                icon="info"
                text="Sites connected to this wallet lose access to it."
              />
            </div>
            <AcknowledgeRow
              label={SEED_SAVED}
              checked={seedSaved}
              onChange={setSeedSaved}
            />
            <AcknowledgeRow
              label={IRREVERSIBLE}
              checked={understandIrreversible}
              onChange={setUnderstandIrreversible}
            />
            <div className={styles.buttons}>
              <Button
                onClickHandle={() => setStep('password')}
                disabled={!seedSaved || !understandIrreversible}
                extraStyleClasses={[styles.action]}
                dataTestId="delete-wallet-continue"
              >
                Delete wallet
              </Button>
              <Button
                alternate
                onClickHandle={close}
                extraStyleClasses={[styles.action]}
                dataTestId="delete-wallet-cancel"
              >
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <form
            className={styles.form}
            onSubmit={submitPassword}
          >
            <div className={styles.head}>
              <span className={styles.tile}>
                <Icon
                  name="lock"
                  size={22}
                  color="var(--mo-accent)"
                />
              </span>
              <h2 className={styles.title}>Confirm with your password</h2>
            </div>
            <p className={styles.lead}>
              Enter the password of {name} to delete it from this device.
            </p>
            <div className={styles.field}>
              <Input
                password
                value={password}
                placeholder="Password"
                focus
                validity={error === WRONG_PASSWORD ? 'invalid' : null}
                onChangeHandle={(event) => {
                  setPassword(event.target.value)
                  setError('')
                }}
              />
            </div>
            <p
              className={styles.error}
              role="alert"
              data-testid="delete-wallet-error"
            >
              {error}
            </p>
            <div className={styles.buttons}>
              <Button
                buttonType="submit"
                disabled={!password || busy}
                extraStyleClasses={[styles.action]}
                dataTestId="delete-wallet-submit"
              >
                {busy ? 'Deleting…' : 'Delete wallet'}
              </Button>
              <Button
                alternate
                onClickHandle={backToConfirm}
                disabled={busy}
                extraStyleClasses={[styles.action]}
                dataTestId="delete-wallet-back"
              >
                Back
              </Button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  )
}

export default DeleteAccount
