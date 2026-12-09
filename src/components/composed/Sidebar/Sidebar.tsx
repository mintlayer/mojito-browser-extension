import { useContext } from 'react'

import { Navigation, UpdateButton } from '@ComposedComponents'

import WalletAvatar, {
  avatarVariantOf,
} from '../../basic/WalletAvatar/WalletAvatar'

import { ReactComponent as LogoIcon } from '@Assets/images/logo.svg'
import { ReactComponent as CopyIcon } from '@Assets/images/icon-copy.svg'
import { ReactComponent as SuccessIcon } from '@Assets/images/icon-success.svg'

import { AccountContext } from '@Contexts'
import { useCopyFeedback } from '@Hooks'

import styles from './Sidebar.module.css'

const Sidebar = () => {
  const { accountName, addresses, isAccountUnlocked, accountID } =
    useContext(AccountContext)
  const { copied, copy } = useCopyFeedback(1200)

  const unlocked = isAccountUnlocked()

  if (!unlocked) return null

  const mlAddress =
    addresses.mlAddresses &&
    addresses.mlAddresses.mlReceivingAddresses &&
    addresses.mlAddresses.mlReceivingAddresses[0]

  const shortenAddress = (addr: string) => {
    if (!addr) return ''
    return addr.length > 16 ? `${addr.slice(0, 8)}...${addr.slice(-5)}` : addr
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.top}>
        <div className={styles.logoRow}>
          <LogoIcon className={styles.logoIcon} />
          <span className={styles.logoText}>Mojito</span>
          <UpdateButton />
        </div>

        {mlAddress && (
          <div className={styles.accountCard}>
            <WalletAvatar variant={avatarVariantOf(accountID)} />
            <div className={styles.accountInfo}>
              <span className={styles.accountName}>{accountName}</span>
              <span className={styles.accountAddress}>
                {shortenAddress(mlAddress)}
              </span>
            </div>
            <button
              className={styles.copyBtn}
              onClick={() => copy(mlAddress)}
            >
              {copied ? (
                <SuccessIcon className={styles.copyIcon} />
              ) : (
                <CopyIcon className={styles.copyIcon} />
              )}
            </button>
          </div>
        )}
      </div>

      <Navigation toggleMenu={false} />
    </aside>
  )
}

export default Sidebar
