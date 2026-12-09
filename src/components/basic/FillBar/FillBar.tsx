import styles from './FillBar.module.css'

interface FillBarProps {
  percent: number
}

const MIN_SHOWN = 2

const FillBar = ({ percent }: FillBarProps) => (
  <div
    className={styles.track}
    data-testid="fill-bar"
  >
    <div
      className={styles.fill}
      style={{ width: `${Math.max(percent, MIN_SHOWN)}%` }}
    />
  </div>
)

export default FillBar
