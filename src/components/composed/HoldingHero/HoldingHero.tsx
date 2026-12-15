import ChangeChip from '../../basic/ChangeChip/ChangeChip'
import TokenBadge, { TokenBadgeSpec } from '../../basic/TokenBadge/TokenBadge'
import { Portfolio } from '@Helpers'

import styles from './HoldingHero.module.css'

interface HoldingHeroProps {
  badge: TokenBadgeSpec
  balance: string
  symbol: string
  worth: string | null
  change: { text: string; tone: 'up' | 'down' | 'flat' } | null
  hidden: boolean
}

const HoldingHero = ({
  badge,
  balance,
  symbol,
  worth,
  change,
  hidden,
}: HoldingHeroProps) => (
  <div
    className={styles.hero}
    data-testid="holding-hero"
  >
    <TokenBadge
      {...badge}
      size="hero"
      gradient
    />
    <p
      className={styles.balance}
      aria-label={hidden ? 'Balance hidden' : `Balance ${balance} ${symbol}`}
      data-testid="holding-balance"
    >
      {hidden ? Portfolio.MASK_AMOUNT : balance}
      <span className={styles.symbol}> {symbol}</span>
    </p>
    {worth !== null && (
      <p
        className={styles.worth}
        data-testid="holding-worth"
      >
        {hidden ? Portfolio.MASK_WORTH : worth}
      </p>
    )}
    {change !== null && (
      <span className={styles.chip}>
        <ChangeChip {...change} />
      </span>
    )}
  </div>
)

export default HoldingHero
