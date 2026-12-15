import styles from './PoolTag.module.css'

type PoolTagTone = 'plain' | 'accent' | 'pending' | 'warn' | 'dashed'

interface PoolTagProps {
  label: string
  tone?: PoolTagTone
}

const PoolTag = ({ label, tone = 'plain' }: PoolTagProps) => (
  <span
    className={tone === 'plain' ? styles.tag : `${styles.tag} ${styles[tone]}`}
    data-testid="pool-tag"
  >
    {label}
  </span>
)

export type { PoolTagTone }
export default PoolTag
