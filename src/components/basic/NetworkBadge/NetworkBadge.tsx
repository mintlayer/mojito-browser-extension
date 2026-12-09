import styles from './NetworkBadge.module.css'

const NetworkBadge = ({ isTestnet }: { isTestnet: boolean }) =>
  isTestnet ? (
    <span
      className={styles.badge}
      data-testid="network-badge"
    >
      Testnet
    </span>
  ) : null

export default NetworkBadge
