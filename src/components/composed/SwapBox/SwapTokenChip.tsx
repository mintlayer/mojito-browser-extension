import { Icon, Tag, TokenBadge } from '@BasicComponents'
import type { TokenBadgeSpec } from '../../basic/TokenBadge/TokenBadge'

import styles from './SwapBox.module.css'

interface SwapTokenChipProps {
  badge: TokenBadgeSpec
  name: string
  unlisted: boolean
  onClick: () => void
  dataTestId: string
}

const SwapTokenChip = ({
  badge,
  name,
  unlisted,
  onClick,
  dataTestId,
}: SwapTokenChipProps) => (
  <button
    type="button"
    className={styles.chip}
    onClick={onClick}
    data-testid={dataTestId}
  >
    <TokenBadge
      {...badge}
      size="chip"
    />
    <span className={styles.chipName}>{name}</span>
    {unlisted && <Tag c="warn">Unlisted</Tag>}
    <Icon
      name="chevron_d"
      size={14}
      stroke={2.2}
      color="var(--mo-ink-400)"
    />
  </button>
)

export default SwapTokenChip
