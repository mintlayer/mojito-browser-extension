import { useState, useContext } from 'react'

import { SettingsRow } from '@ComposedComponents'
import { AccountContext } from '@Contexts'
import { Account } from '@Entities'

const SettingsBackup = () => {
  const { accountID, accountName } = useContext(AccountContext)
  const [errorMessage, setErrorMessage] = useState('')
  const accountObj = {
    id: accountID,
    name: accountName,
  }

  const onBackupWallet = async (account) => {
    setErrorMessage('')
    if (!account.id) {
      setErrorMessage('No wallet is available to back up.')
      return
    }
    try {
      await Account.backupAccountToJSON(account)
    } catch (error) {
      console.error(error)
      setErrorMessage(
        error?.code === 'ENCRYPTION_OUTDATED'
          ? error.message
          : 'Backup failed. Please try again.',
      )
    }
  }

  return (
    <SettingsRow
      icon="share"
      title="Back up wallet"
      subtitle={errorMessage || 'Encrypted JSON file'}
      subtitleTone={errorMessage ? 'danger' : 'default'}
      onClick={() => onBackupWallet(accountObj)}
      dataTestId="settings-backup-component"
    />
  )
}

export default SettingsBackup
