import Icon from '../Icon/Icon'

import styles from './SuccessTile.module.css'

const SuccessTile = () => (
  <div
    className={styles.tile}
    data-testid="success-tile"
  >
    <Icon
      name="check"
      size={54}
      stroke={2.4}
      color="var(--mo-accent)"
    />
  </div>
)

export default SuccessTile
