import Icon from '../../basic/Icon/Icon'
import TokenBadge, { TokenBadgeSpec } from '../../basic/TokenBadge/TokenBadge'

import styles from './AssetPicker.module.css'

interface AssetPickerProps {
  badge: TokenBadgeSpec
  name: string
  caption: string
  onClick: () => void
}

const LABEL = 'Asset'

const AssetPicker = ({ badge, name, caption, onClick }: AssetPickerProps) => (
  <div>
    <span className={styles.label}>{LABEL}</span>
    <button
      type="button"
      className={styles.row}
      onClick={onClick}
      aria-label={`${LABEL}: ${name}. Choose another`}
      data-testid="asset-picker"
    >
      <TokenBadge {...badge} />
      <span className={styles.text}>
        <span className={styles.name}>{name}</span>
        <span className={styles.caption}>{caption}</span>
      </span>
      <Icon
        name="chevron_d"
        size={18}
        color="var(--mo-ink-400)"
      />
    </button>
  </div>
)

export default AssetPicker
