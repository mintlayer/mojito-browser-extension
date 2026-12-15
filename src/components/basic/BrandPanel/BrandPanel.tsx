import { ReactComponent as LogoIcon } from '@Assets/images/logo.svg'

import styles from './BrandPanel.module.css'

const BrandPanel = () => {
  return (
    <div
      className={styles.brandPanel}
      data-testid="brand-panel"
    >
      <div
        className={styles.blades}
        aria-hidden="true"
      >
        <LogoIcon className={styles.bladesLogo} />
      </div>
      <span className={styles.wordmark}>Mojito</span>
    </div>
  )
}

export default BrandPanel
