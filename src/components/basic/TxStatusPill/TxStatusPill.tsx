import Icon from '../Icon/Icon'

import styles from './TxStatusPill.module.css'

interface TxStatusPillProps {
  status: 'confirmed' | 'pending'
}

const TxStatusPill = ({ status }: TxStatusPillProps) => {
  const confirmed = status === 'confirmed'
  return (
    <span
      role="status"
      className={`${styles.pill} ${confirmed ? styles.confirmed : styles.pending}`}
      data-testid="tx-status-pill"
    >
      {confirmed ? (
        <Icon
          name="check"
          size={15}
          stroke={2.6}
          color="var(--mo-accent)"
        />
      ) : (
        <span
          className={styles.spinner}
          data-testid="tx-status-spinner"
        />
      )}
      {confirmed ? 'Confirmed' : 'Pending'}
    </span>
  )
}

export default TxStatusPill
