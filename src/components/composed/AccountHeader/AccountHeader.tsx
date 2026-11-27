import Icon from '../../basic/Icon/Icon'
import WalletAvatar from '../../basic/WalletAvatar/WalletAvatar'
import { Wallet } from '@Helpers'

import styles from './AccountHeader.module.css'

interface AccountHeaderProps {
  name?: string
  isTestnet: boolean
  hidden: boolean
  avatarVariant?: number
  onToggleHidden: () => void
}

// The mobile wallet's header over the balance.
const AccountHeader = ({
  name,
  isTestnet,
  hidden,
  avatarVariant = 0,
  onToggleHidden,
}: AccountHeaderProps) => (
  <div
    className={styles.header}
    data-testid="account-header"
  >
    <WalletAvatar variant={avatarVariant} />
    <span
      className={styles.name}
      data-testid="account-name"
    >
      {Wallet.walletName({ name })}
    </span>
    {isTestnet && (
      <span
        className={styles.networkBadge}
        data-testid="network-badge"
      >
        Testnet
      </span>
    )}
    <div className={styles.spacer} />
    <button
      type="button"
      className={styles.iconButton}
      onClick={onToggleHidden}
      aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
      data-testid="toggle-hidden"
    >
      <Icon
        name={hidden ? 'eye_off' : 'eye'}
        size={21}
        stroke={1.7}
      />
    </button>
  </div>
)

export default AccountHeader
