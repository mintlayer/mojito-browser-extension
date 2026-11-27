import { useState, useEffect, useContext } from 'react'
import { useNavigate } from 'react-router'

import { AccountContext } from '@Contexts'

import {
  ConfirmPhraseStep,
  NameStep,
  PasswordStep,
  RecoveryPhraseStep,
} from '../WalletSetup'

import styles from './CreateAccount.module.css'

interface CreateAccountProps {
  step: number
  setStep: (step: number) => void
  words?: string[]
  onStepsFinished?: (name: string, password: string, wallets: string[]) => void
  onGenerateMnemonic?: () => void
  defaultBTCWordList?: string[]
  error?: string
}

const TOTAL_STEPS = 4
const SELECTED_WALLETS = ['btc', 'ml']

const CreateAccount = ({
  step,
  setStep,
  words = [],
  onStepsFinished,
  onGenerateMnemonic,
  defaultBTCWordList = [],
  error,
}: CreateAccountProps) => {
  const [accountName, setAccountName] = useState<string | undefined>()

  const navigate = useNavigate()
  const { setCustomBackAction } = useContext(AccountContext)

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    if (!words.length && onGenerateMnemonic) onGenerateMnemonic()
  }, [])

  useEffect(() => {
    const goToPrevStep = () => (step < 2 ? navigate(-1) : setStep(step - 1))
    setCustomBackAction(() => goToPrevStep)
    return () => setCustomBackAction(null)
  }, [step])
  /* eslint-enable react-hooks/exhaustive-deps */

  const goToNextStep = () => setStep(step + 1)

  const handleName = (name: string) => {
    setAccountName(name)
    goToNextStep()
  }

  const handlePassword = (password: string) => {
    if (!accountName) {
      setStep(3)
      return
    }
    onStepsFinished?.(accountName, password, SELECTED_WALLETS)
  }

  return (
    <div
      data-testid="set-account"
      className={styles.setAccountContainer}
    >
      {step === 1 && (
        <RecoveryPhraseStep
          words={words}
          total={TOTAL_STEPS}
          current={1}
          onDone={goToNextStep}
        />
      )}
      {step === 2 && (
        <ConfirmPhraseStep
          words={words}
          wordList={defaultBTCWordList}
          total={TOTAL_STEPS}
          current={2}
          onDone={goToNextStep}
        />
      )}
      {step === 3 && (
        <NameStep
          total={TOTAL_STEPS}
          current={3}
          initialName={accountName}
          onDone={handleName}
        />
      )}
      {step === 4 && (
        <PasswordStep
          total={TOTAL_STEPS}
          current={4}
          onDone={handlePassword}
          failure={error}
        />
      )}
    </div>
  )
}
export default CreateAccount
