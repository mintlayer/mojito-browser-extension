import { CopyButton } from '@ComposedComponents'

import styles from './HtlcSecretCard.module.css'

interface HtlcSecretCardProps {
  secret: string
  secretHash: string
}

const HtlcSecretCard = ({ secret, secretHash }: HtlcSecretCardProps) => (
  <div
    className={styles.card}
    data-testid="htlc-secret"
  >
    <p className={styles.title}>HTLC secret generated</p>
    {[
      ['Secret', secret],
      ['Secret hash', secretHash],
    ].map(([label, value]) => (
      <div
        className={styles.row}
        key={label}
      >
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>{value}</span>
        <CopyButton content={value} />
      </div>
    ))}
    <p className={styles.note}>
      Save this secret. You need it to claim the HTLC later.
    </p>
  </div>
)

export default HtlcSecretCard
