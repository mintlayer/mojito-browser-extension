import React, { useContext } from 'react'
import { AccountContext } from '@Contexts'

import AccountCard from './AccountCard'
import {
  avatarVariantOf,
  walletSweep,
} from '../../basic/WalletAvatar/WalletAvatar'
import styles from './Login.module.css'

interface Account {
  id: string | number
  name: string
}

interface LoginProps {
  accounts: Account[]
  onSelect?: (account: Account) => void
  onCreate?: () => void
}

const Login = ({ accounts, onSelect, onCreate }: LoginProps) => {
  const { setRemoveAccountPopupOpen, setDeletingAccount } =
    useContext(AccountContext)
  const onSelectAccount = (account: Account) => onSelect && onSelect(account)
  const onCreateAccount = () => onCreate && onCreate()

  const onDeleteAccount = (e: React.MouseEvent, account: Account) => {
    e.stopPropagation()
    setDeletingAccount(account)
    setRemoveAccountPopupOpen(true)
  }

  return (
    <div
      data-testid="list-accounts"
      className={styles.container}
    >
      <h2 className={styles.heading}>Choose an account</h2>
      <p className={styles.subtitle}>Select which wallet to unlock</p>

      <ul className={styles.list}>
        {accounts.map((account) => (
          <AccountCard
            key={account.id}
            account={account}
            gradient={walletSweep(avatarVariantOf(account.id))}
            onSelect={onSelectAccount}
            onDelete={onDeleteAccount}
          />
        ))}
      </ul>

      <button
        className={styles.addButton}
        onClick={onCreateAccount}
        data-testid="add-wallet-button"
      >
        <span className={styles.addIcon}>+</span>
        Add or import wallet
      </button>
    </div>
  )
}

export default Login
