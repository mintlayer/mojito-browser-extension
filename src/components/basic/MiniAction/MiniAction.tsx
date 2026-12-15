import Icon from '../Icon/Icon'

import styles from './MiniAction.module.css'

interface MiniActionProps {
  icon: string
  label: string
  stroke: number
  onClick?: () => void
  href?: string
  dataTestId?: string
}

const MiniAction = ({
  icon,
  label,
  stroke,
  onClick,
  href,
  dataTestId,
}: MiniActionProps) => {
  const content = (
    <>
      <Icon
        name={icon}
        size={15}
        stroke={stroke}
      />
      <span className={styles.label}>{label}</span>
    </>
  )
  if (href) {
    return (
      <a
        className={styles.action}
        href={href}
        target="_blank"
        rel="noreferrer"
        data-testid={dataTestId}
      >
        {content}
      </a>
    )
  }
  return (
    <button
      type="button"
      className={styles.action}
      onClick={onClick}
      data-testid={dataTestId}
    >
      {content}
    </button>
  )
}

export default MiniAction
