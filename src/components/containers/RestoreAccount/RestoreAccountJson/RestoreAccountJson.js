import { useState, useEffect, useContext } from 'react'
import { useNavigate } from 'react-router'

import { TextLink } from '@BasicComponents'
import { SecurityNote, StepScreen, WalletReady } from '@ComposedComponents'
import { Account } from '@Entities'
import { AccountContext } from '@Contexts'

import FileUpload from './FileUpload'
import WalletDetails from './WalletDetails'

import styles from './RestoreAccountJson.module.css'

const TOTAL_STEPS = 2
const RESTORE_FAILED = 'Error restoring account from JSON file.'
const UNTRUSTED_FILE =
  'This wallet came from a file, not from this device. Only restore backups from sources you trust — never move funds into a wallet you did not create yourself.'

const RestoreAccountJson = ({ onUsePhrase }) => {
  const navigate = useNavigate()
  const { setCustomBackAction } = useContext(AccountContext)
  const [step, setStep] = useState(1)
  const [errorMessage, setErrorMessage] = useState('')
  const [fileContent, setFileContent] = useState(null)
  const [fileName, setFileName] = useState('')
  const [restoring, setRestoring] = useState(false)

  const goToLogin = () => navigate('/')

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const goBack = () => {
      if (step === 2) {
        setErrorMessage('')
        setStep(1)
        return
      }
      if (step === 1 && onUsePhrase) {
        onUsePhrase()
        return
      }
      goToLogin()
    }
    setCustomBackAction(() => goBack)
    return () => setCustomBackAction(null)
  }, [step])
  /* eslint-enable react-hooks/exhaustive-deps */

  const restore = async () => {
    setRestoring(true)
    setErrorMessage('')
    try {
      await Account.restoreAccountFromJSON(fileContent)
      setStep(3)
    } catch (error) {
      console.error(error)
      setErrorMessage(RESTORE_FAILED)
    } finally {
      setRestoring(false)
    }
  }

  if (step === 3) {
    return (
      <WalletReady
        title="Your wallet is restored"
        message={`${fileContent.name} is back on this device. Unlock it with the password it had when you backed it up.`}
        note={<SecurityNote text={UNTRUSTED_FILE} />}
        actionLabel="Unlock wallet"
        onOpen={goToLogin}
      />
    )
  }

  if (step === 2) {
    return (
      <StepScreen
        total={TOTAL_STEPS}
        current={2}
        title="Confirm wallet details"
        subtitle="Review what the backup file holds before you restore it."
        actionLabel="Restore wallet"
        actionDisabled={restoring}
        actionTestId="backup-restore"
        onSubmit={restore}
        dataTestId="backup-details-step"
      >
        <WalletDetails fileContent={fileContent} />
        <p
          className={styles.error}
          role="alert"
          data-testid="backup-restore-error"
        >
          {errorMessage}
        </p>
      </StepScreen>
    )
  }

  return (
    <StepScreen
      total={TOTAL_STEPS}
      current={1}
      title="Restore from a backup"
      subtitle="Choose the JSON file you exported from Mojito."
      actionLabel="Continue"
      actionDisabled={!fileContent}
      actionTestId="backup-continue"
      onSubmit={() => setStep(2)}
      afterAction={
        onUsePhrase && (
          <TextLink
            label="Use a recovery phrase instead"
            onClick={onUsePhrase}
            dataTestId="restore-use-phrase"
          />
        )
      }
      dataTestId="backup-file-step"
    >
      <FileUpload
        fileContent={fileContent}
        setFileContent={setFileContent}
        fileName={fileName}
        setFileName={setFileName}
        errorMessage={errorMessage}
        setErrorMessage={setErrorMessage}
      />
    </StepScreen>
  )
}
export default RestoreAccountJson
