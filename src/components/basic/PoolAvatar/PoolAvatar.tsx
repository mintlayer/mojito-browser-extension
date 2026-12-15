import styles from './PoolAvatar.module.css'

interface PoolAvatarProps {
  initials: string
  size?: number
}

const PoolAvatar = ({ initials, size = 40 }: PoolAvatarProps) => (
  <span
    className={styles.avatar}
    style={{
      width: size,
      height: size,
      borderRadius: size / 3,
      fontSize: size * 0.33,
    }}
    aria-hidden="true"
    data-testid="pool-avatar"
  >
    {initials}
  </span>
)

export default PoolAvatar
