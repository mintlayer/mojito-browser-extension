import Icon from '../Icon/Icon'

import styles from './SummaryCard.module.css'

interface SummaryCardProps {
  icon: string
  title: string
  value: string
  caption: string
  onClick: () => void
  dataTestId?: string
}

const SummaryCard = ({
  icon,
  title,
  value,
  caption,
  onClick,
  dataTestId,
}: SummaryCardProps) => (
  <button
    type="button"
    className={styles.card}
    onClick={onClick}
    aria-label={`${title}: ${value}, ${caption}`}
    data-testid={dataTestId}
  >
    <span className={styles.head}>
      <Icon
        name={icon}
        size={15}
        stroke={1.9}
        color="var(--mo-accent)"
      />
      <span className={styles.title}>{title}</span>
      <Icon
        name="chevron_r"
        size={14}
        stroke={2}
        color="var(--mo-ink-400)"
      />
    </span>
    <span className={styles.value}>{value}</span>
    <span className={styles.caption}>{caption}</span>
  </button>
)

export default SummaryCard
