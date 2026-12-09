import { ReactNode } from 'react'

import styles from './ScreenTitle.module.css'

interface ScreenTitleProps {
  title: string
  trailing?: ReactNode
}

const ScreenTitle = ({ title, trailing }: ScreenTitleProps) => (
  <div
    className={styles.row}
    data-testid="screen-title"
  >
    <h1 className={styles.title}>{title}</h1>
    {trailing}
  </div>
)

export default ScreenTitle
