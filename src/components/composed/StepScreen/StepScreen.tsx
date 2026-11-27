import { FormEvent, ReactNode } from 'react'

import { Button, SegmentBar } from '@BasicComponents'

import styles from './StepScreen.module.css'

interface StepScreenProps {
  total: number
  current: number
  title: string
  subtitle?: ReactNode
  children?: ReactNode
  actionLabel: string
  actionDisabled?: boolean
  actionTestId?: string
  beforeAction?: ReactNode
  afterAction?: ReactNode
  onSubmit: () => void
  dataTestId?: string
}

const StepScreen = ({
  total,
  current,
  title,
  subtitle,
  children,
  actionLabel,
  actionDisabled = false,
  actionTestId = 'step-continue',
  beforeAction,
  afterAction,
  onSubmit,
  dataTestId = 'step-screen',
}: StepScreenProps) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!actionDisabled) onSubmit()
  }

  return (
    <form
      className={styles.screen}
      onSubmit={handleSubmit}
      noValidate
      data-testid={dataTestId}
    >
      <div className={styles.steps}>
        <SegmentBar
          total={total}
          filled={current}
          label={`Step ${current} of ${total}`}
        />
      </div>
      <div className={styles.body}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        {children}
      </div>
      <div className={styles.footer}>
        {beforeAction}
        <Button
          buttonType="submit"
          disabled={actionDisabled}
          extraStyleClasses={[styles.action]}
          dataTestId={actionTestId}
        >
          {actionLabel}
        </Button>
        {afterAction}
      </div>
    </form>
  )
}

export default StepScreen
