import { ReactNode } from 'react'

import Icon from '../../basic/Icon/Icon'
import BeSheet from '../BeSheet/BeSheet'

import styles from './ChoiceSheet.module.css'

interface Choice {
  id: string
  label: string
  description?: string
  badge?: ReactNode
}

interface ChoiceSheetProps {
  open: boolean
  title: string
  subtitle?: string
  choices: Choice[]
  selected: string
  onPick: (id: string) => void
  onClose: () => void
}

// The mobile wallet's sheet of options, one of them ticked.
const ChoiceSheet = ({
  open,
  title,
  subtitle,
  choices,
  selected,
  onPick,
  onClose,
}: ChoiceSheetProps) => (
  <BeSheet
    open={open}
    onClose={onClose}
    title={title}
  >
    {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
    <div
      className={styles.list}
      role="radiogroup"
      aria-label={title}
    >
      {choices.map((choice) => {
        const ticked = choice.id === selected
        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={ticked}
            className={styles.row}
            onClick={() => onPick(choice.id)}
          >
            {choice.badge}
            <span className={styles.main}>
              <span className={styles.label}>{choice.label}</span>
              {choice.description && (
                <span className={styles.description}>{choice.description}</span>
              )}
            </span>
            {ticked && (
              <Icon
                name="check"
                size={19}
                stroke={2.2}
                className={styles.check}
              />
            )}
          </button>
        )
      })}
    </div>
  </BeSheet>
)

export type { Choice }
export default ChoiceSheet
