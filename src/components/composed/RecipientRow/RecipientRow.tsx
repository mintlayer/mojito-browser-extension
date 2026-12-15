import Icon from '../../basic/Icon/Icon'

import styles from './RecipientRow.module.css'

interface RecipientRowProps {
  name: string
  address: string
  onClick: () => void
}

const RecipientRow = ({ name, address, onClick }: RecipientRowProps) => (
  <button
    type="button"
    className={styles.row}
    onClick={onClick}
    aria-label={`${name}, ${address}`}
    data-testid="recipient-row"
  >
    <span className={styles.badge}>
      <Icon
        name="arrow_up"
        size={18}
        stroke={2}
        color="var(--mo-accent)"
      />
    </span>
    <span className={styles.text}>
      <span className={styles.name}>{name}</span>
      <span className={styles.address}>{address}</span>
    </span>
  </button>
)

export default RecipientRow
