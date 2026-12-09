import { Icon } from '@BasicComponents'

import styles from './SiteHead.module.css'

interface SiteHeadProps {
  site: { host: string; origin: string } | null
}

const SiteHead = ({ site }: SiteHeadProps) => (
  <div
    className={styles.head}
    data-testid="connect-site"
  >
    <span className={styles.avatar}>
      <Icon
        name="globe"
        size={24}
        color="var(--mo-accent)"
      />
    </span>
    <div className={styles.names}>
      <h2 className={styles.host}>{site ? site.host : 'Unknown website'}</h2>
      {site && <p className={styles.origin}>{site.origin}</p>}
    </div>
  </div>
)

export default SiteHead
