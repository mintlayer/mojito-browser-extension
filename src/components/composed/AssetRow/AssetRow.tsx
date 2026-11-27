import ListRow from '../../basic/ListRow/ListRow'
import Tag from '../../basic/Tag/Tag'
import TokenBadge, { badgeOfAsset } from '../../basic/TokenBadge/TokenBadge'
import { Portfolio } from '@Helpers'

import styles from './AssetRow.module.css'

export interface DesignAsset {
  id: string
  name: string
  symbol: string
  chain: string
  amount: number
  // Wallet-owned coin/token classification (never derivable from the
  // issuer-chosen name/symbol — an attacker token tickeried "ML" must keep
  // its Token tag). Absent type renders untagged: the fail-safe direction.
  type?: 'coin' | 'token'
  price?: number
  change24h?: number
  decimals?: number
  testnet?: boolean
  hidden?: boolean
  disabled?: boolean
  onClick?: () => void
}

const DISPLAY_PLACES = 4

// One holding, as the mobile wallet's list draws it.
const AssetRow = ({ a }: { a: DesignAsset }) => {
  const worth = a.price != null ? a.amount * a.price : null
  const places =
    a.decimals != null ? Math.min(a.decimals, DISPLAY_PLACES) : DISPLAY_PLACES
  const caption = a.hidden
    ? `${Portfolio.MASK_AMOUNT} ${a.symbol}`
    : Portfolio.formatQuantity(a.amount, places, a.symbol)
  const amount = a.hidden ? Portfolio.MASK_WORTH : Portfolio.formatWorth(worth)
  const meta = a.disabled
    ? 'Sync issue'
    : a.change24h != null && worth !== null
      ? Portfolio.formatPercent(a.change24h)
      : null
  const metaTone = a.disabled
    ? 'flat'
    : Portfolio.toneOfChange(a.change24h ?? 0)
  return (
    <ListRow
      dataTestId="crypto-item"
      badge={<TokenBadge {...badgeOfAsset(a)} />}
      title={
        <span className={styles.title}>
          <span className={styles.name}>
            {Portfolio.holdingName(a.name, !!a.testnet)}
          </span>
          {a.type === 'token' && <Tag c="grey">Token</Tag>}
        </span>
      }
      caption={caption}
      amount={amount}
      meta={meta}
      metaTone={metaTone}
      disabled={a.disabled}
      onClick={a.onClick}
    />
  )
}

export default AssetRow
