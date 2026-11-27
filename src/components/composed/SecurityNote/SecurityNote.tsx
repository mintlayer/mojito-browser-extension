import { Icon } from '@BasicComponents'

import styles from './SecurityNote.module.css'

interface SecurityNoteProps {
  text: string
  icon?: 'shield' | 'info'
}

const SecurityNote = ({ text, icon = 'shield' }: SecurityNoteProps) => (
  <div
    className={styles.note}
    data-testid="security-note"
  >
    <Icon
      name={icon}
      size={15}
      stroke={1.7}
      color="var(--mo-accent)"
      className={styles.icon}
    />
    <p className={styles.text}>{text}</p>
  </div>
)

export default SecurityNote
