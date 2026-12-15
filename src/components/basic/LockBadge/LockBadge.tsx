import Icon from '../Icon/Icon'

import styles from './LockBadge.module.css'

const LockBadge = () => (
  <span
    className={styles.badge}
    data-testid="lock-badge"
  >
    <Icon
      name="lock"
      size={18}
      stroke={2}
      color="var(--mo-lock-fg)"
    />
  </span>
)

export default LockBadge
