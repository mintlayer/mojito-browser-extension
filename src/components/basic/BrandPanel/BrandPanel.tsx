import { ReactComponent as LogoIcon } from '@Assets/images/logo.svg'

import styles from './BrandPanel.module.css'

const BrandPanel = () => {
  return (
    <div className={styles.brandPanel}>
      <div
        className={styles.blades}
        aria-hidden="true"
      >
        <LogoIcon className={styles.bladesLogo} />
      </div>
      <div className={styles.brandContent}>
        <LogoIcon className={styles.brandLogo} />
        <span className={styles.brandTitle}>Mojito</span>
        <p className={styles.brandSubtitle}>
          Your non-custodial
          <br />
          Mintlayer wallet
        </p>
      </div>
    </div>
  )
}

export default BrandPanel
