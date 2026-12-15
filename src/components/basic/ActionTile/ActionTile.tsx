import Icon from '../Icon/Icon'

import styles from './ActionTile.module.css'

interface ActionTileProps {
  icon: string
  label: string
  variant?: 'filled' | 'outlined'
  dimmed?: boolean
  stroke?: number
  onClick?: () => void
  dataTestId?: string
}

// The mobile wallet's square action under the balance.
const ActionTile = ({
  icon,
  label,
  variant = 'outlined',
  dimmed = false,
  stroke = 2.1,
  onClick,
  dataTestId,
}: ActionTileProps) => {
  const classes = [styles.tile, styles[variant]]
  if (dimmed) classes.push(styles.dimmed)
  return (
    <button
      type="button"
      className={classes.join(' ')}
      onClick={onClick}
      data-testid={dataTestId}
    >
      <Icon
        name={icon}
        size={21}
        stroke={stroke}
      />
      <span className={styles.label}>{label}</span>
    </button>
  )
}

export default ActionTile
