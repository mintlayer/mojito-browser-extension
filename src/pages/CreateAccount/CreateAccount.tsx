import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { LoadingScreen, WalletReady } from '@ComposedComponents'
import { CreateAccount } from '@ContainerComponents'

import { Account, loadAccountSubRoutines } from '@Entities'
import { AccountContext } from '@Contexts'
import { BTC, BTC_ADDRESS_TYPE_ENUM } from '@Cryptos'

import { PageWrapper } from '@BasicComponents'
import styles from './CreateAccount.module.css'

const CREATE_FAILED =
  'Your wallet could not be saved on this device. Please try again.'

const CreateAccountPage = () => {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [words, setWords] = useState<string[]>([])
  const { setWalletInfo, setCustomBackAction } = useContext(AccountContext)
  const [creatingWallet, setCreatingWallet] = useState(false)
  const [createdName, setCreatedName] = useState<string | null>(null)
  const [needsUnlock, setNeedsUnlock] = useState(false)
  const [createError, setCreateError] = useState('')

  const generateMnemonic = async () => {
    const { generateNewAccountMnemonic } = await loadAccountSubRoutines()
    const mnemonic = await generateNewAccountMnemonic()
    setWords((current) => (current.length ? current : mnemonic.split(' ')))
  }

  const openWallet = () => navigate(needsUnlock ? '/' : '/dashboard')

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!createdName) return
    setCustomBackAction(() => openWallet)
    return () => setCustomBackAction(null)
  }, [createdName, needsUnlock])
  /* eslint-enable react-hooks/exhaustive-deps */

  const createAccount = (
    accountName: string,
    accountPassword: string,
    selectedWallets: string[],
  ) => {
    setCreateError('')
    setCreatingWallet(true)
    let accountID: string | null = null
    const mnemonic = words.join(' ')
    const btcAddressType = BTC_ADDRESS_TYPE_ENUM.NATIVE_SEGWIT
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
        return Account.unlockAccount(id, accountPassword)
      })
      .then(({ addresses, name }) => {
        setWalletInfo(addresses, accountID, name)
        setWords([])
        setCreatedName(name || accountName)
        setCreatingWallet(false)
      })
      .catch((error) => {
        console.error(error)
        setCreatingWallet(false)
        if (accountID) {
          setWords([])
          setNeedsUnlock(true)
          setCreatedName(accountName)
          return
        }
        setCreateError(CREATE_FAILED)
      })
  }

  if (createdName) {
    return (
      <PageWrapper className={styles.createAccountPage}>
        <WalletReady
          title="Your wallet is ready"
          message={
            needsUnlock
              ? `${createdName} has been created on this device. Unlock it with your password to get started.`
              : `${createdName} has been created on this device. Fund it with Bitcoin or ML to get started.`
          }
          actionLabel={needsUnlock ? 'Unlock wallet' : 'Open wallet'}
          onOpen={openWallet}
        />
      </PageWrapper>
    )
  }

  return (
    <PageWrapper className={styles.createAccountPage}>
      {creatingWallet && (
        <LoadingScreen text="Just a sec, we are creating your wallet..." />
      )}
      <div className={creatingWallet ? styles.flowAway : styles.flow}>
        <CreateAccount
          step={step}
          setStep={setStep}
          words={words}
          onStepsFinished={createAccount}
          onGenerateMnemonic={generateMnemonic}
          defaultBTCWordList={BTC.getWordList()}
          error={createError}
        />
      </div>
    </PageWrapper>
  )
}
export default CreateAccountPage
