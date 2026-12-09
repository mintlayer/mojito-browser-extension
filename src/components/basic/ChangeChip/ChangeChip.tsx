import styles from './ChangeChip.module.css'

interface ChangeChipProps {
  text: string
  tone: 'up' | 'down' | 'flat'
}

const ChangeChip = ({ text, tone }: ChangeChipProps) => (
  <span
    className={`${styles.chip} ${tone === 'down' ? styles.falling : ''}`}
    data-testid="change-chip"
  >
    <span className={styles.label}>24h</span>
    <span className={`${styles.value} ${styles[tone]}`}>{text}</span>
  </span>
)

export default ChangeChip
