import { ReactNode } from 'react'

import styles from './EmptyNote.module.css'

interface EmptyNoteProps {
  title: string
  text: string
  children?: ReactNode
  dataTestId?: string
}

const EmptyNote = ({
  title,
  text,
  children,
  dataTestId = 'empty-note',
}: EmptyNoteProps) => (
  <div
    className={styles.note}
    data-testid={dataTestId}
  >
    <p className={styles.title}>{title}</p>
    <p className={styles.text}>{text}</p>
    {children}
  </div>
)

export default EmptyNote
