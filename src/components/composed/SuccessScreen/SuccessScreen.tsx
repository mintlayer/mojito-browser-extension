import { ReactNode } from 'react'

import { Button, Icon, SuccessTile } from '@BasicComponents'

import styles from './SuccessScreen.module.css'

interface SuccessAction {
  label: string
  onClick: () => void
  dataTestId: string
  alternate?: boolean
  outward?: boolean
  autoFocus?: boolean
}

interface SuccessScreenProps {
  title: string
  message: string
  note?: ReactNode
  actions: SuccessAction[]
  dataTestId: string
}

const SuccessScreen = ({
  title,
  message,
  note,
  actions,
  dataTestId,
}: SuccessScreenProps) => (
  <div
    className={styles.screen}
    data-testid={dataTestId}
  >
    <div className={styles.layout}>
      <div className={styles.body}>
        <div className={styles.visual}>
          <SuccessTile />
        </div>
        <div className={styles.text}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.message}>{message}</p>
          {note && <div className={styles.note}>{note}</div>}
        </div>
      </div>
      <div className={styles.footer}>
        {actions.map((action) => (
          <Button
            key={action.dataTestId}
            alternate={action.alternate}
            onClickHandle={action.onClick}
            extraStyleClasses={[styles.action]}
            dataTestId={action.dataTestId}
            autoFocus={action.autoFocus}
          >
            {action.label}
            {action.outward && (
              <Icon
                name="arrow_up_right"
                size={17}
                stroke={2.2}
              />
            )}
          </Button>
        ))}
      </div>
    </div>
  </div>
)

export type { SuccessAction }
export default SuccessScreen
