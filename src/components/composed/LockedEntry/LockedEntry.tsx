import Icon from '../../basic/Icon/Icon'
import LockBadge from '../../basic/LockBadge/LockBadge'

import styles from './LockedEntry.module.css'

interface LockedEntryProps {
  title: string
  caption: string
  onClick: () => void
}

const LockedEntry = ({ title, caption, onClick }: LockedEntryProps) => (
  <button
    type="button"
    className={styles.entry}
    onClick={onClick}
    aria-label={`${title}, ${caption}`}
    data-testid="locked-entry"
  >
    <LockBadge />
    <span className={styles.text}>
      <span className={styles.title}>{title}</span>
      <span className={styles.caption}>{caption}</span>
    </span>
    <Icon
      name="chevron_r"
      size={16}
      stroke={2}
      color="var(--mo-ink-400)"
    />
  </button>
)

export default LockedEntry
