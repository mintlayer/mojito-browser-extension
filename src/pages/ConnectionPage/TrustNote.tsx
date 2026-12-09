import { Icon } from '@BasicComponents'

import styles from './TrustNote.module.css'

interface TrustNoteProps {
  text: string
  dataTestId?: string
}

const TrustNote = ({ text, dataTestId = 'trust-note' }: TrustNoteProps) => (
  <div
    className={styles.note}
    data-testid={dataTestId}
  >
    <Icon
      name="info"
      size={15}
      stroke={1.7}
      color="var(--mo-warn-fg)"
      className={styles.icon}
    />
    <p className={styles.text}>{text}</p>
  </div>
)

export default TrustNote
