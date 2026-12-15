import Icon from '../Icon/Icon'

import styles from './DirectionBadge.module.css'

interface DirectionBadgeProps {
  direction: 'in' | 'out' | 'none'
  kind?: 'swap' | 'stake'
  outlined?: boolean
  pending?: boolean
}

const glyphOf = (direction: string, kind?: string) => {
  if (kind === 'swap') return 'swap'
  if (kind === 'stake') return 'stake'
  return direction === 'in' ? 'arrow_dn' : 'arrow_up'
}

// The mobile wallet's badge in front of a movement: coming in in the accent,
// going out in plain ink, so the two read apart without painting a spend red.
const DirectionBadge = ({
  direction,
  kind,
  outlined = false,
  pending = false,
}: DirectionBadgeProps) => {
  const classes = [styles.circle]
  if (outlined) {
    classes.push(styles.outlined, pending ? styles.pending : styles.accent)
  } else if (direction === 'in') {
    classes.push(styles.incoming)
  } else {
    classes.push(styles.outgoing)
  }
  return (
    <div
      className={classes.join(' ')}
      data-testid="direction-badge"
      aria-hidden="true"
    >
      <Icon
        name={glyphOf(direction, kind)}
        size={19}
        stroke={2.1}
      />
    </div>
  )
}

export default DirectionBadge
