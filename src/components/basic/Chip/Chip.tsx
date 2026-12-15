import Icon from '../Icon/Icon'

import styles from './Chip.module.css'

interface ChipProps {
  label: string
  icon?: string
  compact?: boolean
  disabled?: boolean
  onClick?: () => void
  dataTestId?: string
}

const Chip = ({
  label,
  icon,
  compact = false,
  disabled = false,
  onClick,
  dataTestId = 'chip',
}: ChipProps) => (
  <button
    type="button"
    className={`${styles.chip} ${compact ? styles.compact : ''}`}
    disabled={disabled}
    onClick={onClick}
    data-testid={dataTestId}
  >
    {icon && (
      <Icon
        name={icon}
        size={compact ? 14 : 15}
      />
    )}
    <span className={styles.label}>{label}</span>
  </button>
)

export default Chip
