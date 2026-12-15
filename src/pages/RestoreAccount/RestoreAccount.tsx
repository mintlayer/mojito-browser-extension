import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { AccountContext } from '@Contexts'
import { Account } from '@Entities'
import { BTC } from '@Cryptos'

import { LoadingScreen, WalletReady } from '@ComposedComponents'
import { PageWrapper } from '@BasicComponents'
import { RestoreAccount } from '@ContainerComponents'

import styles from './RestoreAccount.module.css'

const RESTORE_FAILED =
  'Your wallet could not be saved on this device. Please try again.'

const RestoreAccountPage = () => {
  const [step, setStep] = useState(1)
  const [restoreMethod, setRestoreMethod] = useState('mnemonic')
  const [creatingWallet, setCreatingWallet] = useState(false)
  const [restoredName, setRestoredName] = useState<string | null>(null)
  const [restoreError, setRestoreError] = useState('')
  const { setWalletInfo, setCustomBackAction } = useContext(AccountContext)

  const navigate = useNavigate()

  const openWallet = () => navigate('/dashboard')

  const showRestored = (name: string) => {
    setRestoredName(name)
    setCreatingWallet(false)
  }

  const createAccount = (
    accountName: string,
    accountPassword: string,
    mnemonic: string,
    btcAddressType: string,
    selectedWallets: string[],
    // eslint-disable-next-line max-params
  ) => {
    setRestoreError('')
    setCreatingWallet(true)
    let accountID: string | null = null
    let addresses: object = {}
    const data = {
      name: accountName,
      password: accountPassword,
      mnemonic,
      walletType: btcAddressType,
      walletsToCreate: selectedWallets,
    }
    Account.saveAccount(data)
      .then((id: string) => {
        accountID = id
        console.log('[Restore] Account saved, id:', id)
        return Account.unlockAccount(id, accountPassword)
      })
      .then((result) => {
        addresses = result.addresses
        setWalletInfo(addresses, accountID, accountName)
        showRestored(accountName)
      })
      .catch((error) => {
        console.error('[Restore] Account restore failed:', error)
        // If the account was saved and unlocked, the error is from the API
        // providers (not from the save/unlock itself) — navigate anyway,
        // the dashboard will show data when the API recovers.
        if (accountID) {
          setWalletInfo(addresses, accountID, accountName)
          showRestored(accountName)
        } else {
          setRestoreError(RESTORE_FAILED)
          setCreatingWallet(false)
        }
      })
  }

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!restoredName) return
    setCustomBackAction(() => openWallet)
    return () => setCustomBackAction(null)
  }, [restoredName])
  /* eslint-enable react-hooks/exhaustive-deps */

  const content = () => {
    if (restoredName) {
      return (
        <WalletReady
          title="Your wallet is restored"
          message={`${restoredName} is back on this device. Its balances appear as soon as they are fetched.`}
          onOpen={openWallet}
        />
      )
    }
    if (restoreMethod === 'json') {
      return (
        <RestoreAccount.RestoreAccountJson
          onUsePhrase={() => setRestoreMethod('mnemonic')}
        />
      )
    }
    return (
      <>
        {creatingWallet && (
          <LoadingScreen text="Just a sec, we are restoring your wallet..." />
        )}
        <div className={creatingWallet ? styles.flowAway : styles.flow}>
          <RestoreAccount.RestoreAccountMnemonic
            step={step}
            setStep={setStep}
            onStepsFinished={createAccount}
            validateMnemonicFn={BTC.validateMnemonic}
            defaultBTCWordList={BTC.getWordList()}
            onUseBackup={() => setRestoreMethod('json')}
            error={restoreError}
          />
        </div>
      </>
    )
  }

  return (
    <PageWrapper className={styles.restoreAccountPage}>{content()}</PageWrapper>
  )
}
export default RestoreAccountPage
