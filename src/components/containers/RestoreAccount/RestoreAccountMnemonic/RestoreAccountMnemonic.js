import { useState, useEffect, useContext } from 'react'
import { useNavigate } from 'react-router'

import { BTC_ADDRESS_TYPE_ENUM } from '@Cryptos'
import { AccountContext } from '@Contexts'

import { EnterPhraseStep, NameStep, PasswordStep } from '../../WalletSetup'

import './RestoreAccountMnemonic.css'

const TOTAL_STEPS = 3
const SELECTED_WALLETS = ['btc', 'ml']

const RestoreAccountMnemonic = ({
  step,
  setStep,
  onStepsFinished,
  validateMnemonicFn,
  defaultBTCWordList,
  onUseBackup,
  error,
}) => {
  const [words, setWords] = useState()
  const [accountName, setAccountName] = useState()

  const btcAddressType = BTC_ADDRESS_TYPE_ENUM.NATIVE_SEGWIT

  const navigate = useNavigate()
  const { setCustomBackAction } = useContext(AccountContext)

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const goToPrevStep = () => (step < 2 ? navigate(-1) : setStep(step - 1))
    setCustomBackAction(() => goToPrevStep)
    return () => setCustomBackAction(null)
  }, [step])
  /* eslint-enable react-hooks/exhaustive-deps */

  const handlePhrase = (phrase) => {
    setWords(phrase)
    setStep(2)
  }

  const handleName = (name) => {
    setAccountName(name)
    setStep(3)
  }

  const handlePassword = (password) => {
    if (!words || !accountName) {
      setStep(1)
      return
    }
    onStepsFinished(
      accountName,
      password,
      words.join(' '),
      btcAddressType,
      SELECTED_WALLETS,
    )
  }

  return (
    <div
      data-testid="restore-account"
      className="restore-mnemonic"
    >
      {step === 1 && (
        <EnterPhraseStep
          wordList={defaultBTCWordList}
          validateMnemonicFn={validateMnemonicFn}
          total={TOTAL_STEPS}
          current={1}
          initialWords={words}
          onDone={handlePhrase}
          onUseBackup={onUseBackup}
        />
      )}
      {step === 2 && (
        <NameStep
          total={TOTAL_STEPS}
          current={2}
          initialName={accountName}
          onDone={handleName}
        />
      )}
      {step === 3 && (
        <PasswordStep
          total={TOTAL_STEPS}
          current={3}
          onDone={handlePassword}
          failure={error}
        />
      )}
    </div>
  )
}
export default RestoreAccountMnemonic
