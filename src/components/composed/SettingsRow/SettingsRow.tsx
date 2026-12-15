import { ReactNode } from 'react'

import Icon from '../../basic/Icon/Icon'

import styles from './SettingsRow.module.css'

interface SettingsRowProps {
  icon: string
  title: string
  subtitle?: ReactNode
  value?: ReactNode
  trailing?: ReactNode
  tone?: 'default' | 'danger'
  subtitleTone?: 'default' | 'danger'
  onClick?: () => void
  href?: string
  dataTestId?: string
}

// One setting, as the mobile wallet draws it: its icon, its name, and what
// it is set to. A row that goes somewhere ends in a chevron.
const SettingsRow = ({
  icon,
  title,
  subtitle,
  value,
  trailing,
  tone = 'default',
  subtitleTone = 'default',
  onClick,
  href,
  dataTestId,
}: SettingsRowProps) => {
  const pressable = Boolean(onClick || href)
  const content = (
    <>
      <span className={`${styles.iconBox} ${styles[tone]}`}>
        <Icon
          name={icon}
          size={18}
        />
      </span>
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {subtitle ? (
          <span
            className={`${styles.subtitle} ${subtitleTone === 'danger' ? styles.subtitleDanger : ''}`}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
      {value !== undefined && <span className={styles.value}>{value}</span>}
      {trailing ??
        (pressable && (
          <Icon
            name="chevron_r"
            size={16}
            className={styles.chevron}
          />
        ))}
    </>
  )
  const className = `${styles.row} ${pressable ? styles.pressable : ''}`
  if (href) {
    return (
      <a
        className={className}
        href={href}
        target="_blank"
        rel="noreferrer"
        data-testid={dataTestId}
      >
        {content}
      </a>
    )
  }
  if (onClick) {
    return (
      <button
        type="button"
        className={className}
        onClick={onClick}
        data-testid={dataTestId}
      >
        {content}
      </button>
    )
  }
  return (
    <div
      className={className}
      data-testid={dataTestId}
    >
      {content}
    </div>
  )
}

export default SettingsRow
