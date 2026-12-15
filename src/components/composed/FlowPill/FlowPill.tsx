import { ReactNode } from 'react'

import styles from './FlowPill.module.css'

interface FlowPillProps {
  label?: string
  leading?: ReactNode
  children: ReactNode
  dataTestId?: string
}

const FlowPill = ({
  label,
  leading,
  children,
  dataTestId = 'flow-pill',
}: FlowPillProps) => (
  <span
    className={styles.pill}
    data-testid={dataTestId}
  >
    {leading}
    {label && <span className={styles.label}>{label}</span>}
    <span className={styles.value}>{children}</span>
  </span>
)

export default FlowPill
