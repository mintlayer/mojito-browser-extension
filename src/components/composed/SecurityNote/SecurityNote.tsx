import { Icon } from '@BasicComponents'

import styles from './SecurityNote.module.css'

interface SecurityNoteProps {
  text: string
  icon?: 'shield' | 'info' | 'warning'
}

const SecurityNote = ({ text, icon = 'shield' }: SecurityNoteProps) => {
  const warning = icon === 'warning'
  return (
    <div
      className={warning ? `${styles.note} ${styles.warning}` : styles.note}
      data-testid="security-note"
    >
      <Icon
        name={icon}
        size={15}
        stroke={1.7}
        color={warning ? 'var(--mo-warn-fg)' : 'var(--mo-accent)'}
        className={styles.icon}
      />
      <p className={styles.text}>{text}</p>
    </div>
  )
}

export default SecurityNote
