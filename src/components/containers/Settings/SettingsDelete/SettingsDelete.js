import { useContext } from 'react'

import { SettingsRow } from '@ComposedComponents'
import { AccountContext } from '@Contexts'

const SettingsDelete = () => {
  const {
    accountID,
    accountName,
    setRemoveAccountPopupOpen,
    setDeletingAccount,
  } = useContext(AccountContext)
  const currentAccount = { id: accountID, name: accountName }

  const onDeleteClick = (account) => {
    setRemoveAccountPopupOpen(true)
    setDeletingAccount(account)
  }

  return (
    <SettingsRow
      icon="trash"
      tone="danger"
      title="Delete wallet"
      subtitle="Save your seed phrase first"
      onClick={() => onDeleteClick(currentAccount)}
      dataTestId="settings-delete"
    />
  )
}

export default SettingsDelete
