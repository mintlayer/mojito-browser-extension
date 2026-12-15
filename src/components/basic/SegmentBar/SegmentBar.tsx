import styles from './SegmentBar.module.css'

interface SegmentBarProps {
  total: number
  filled: number
  label: string
}

const SegmentBar = ({ total, filled, label }: SegmentBarProps) => (
  <div
    className={styles.row}
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={total}
    aria-valuenow={filled}
    aria-label={label}
    data-testid="segment-bar"
  >
    {Array.from({ length: total }, (_, index) => (
      <span
        key={index}
        className={`${styles.segment} ${index < filled ? styles.filled : ''}`}
      />
    ))}
  </div>
)

export default SegmentBar
