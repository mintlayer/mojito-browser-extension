import { ReactNode } from 'react'

import styles from './DetailCard.module.css'

interface DetailRowSpec {
  label: string
  value: ReactNode
  mono?: boolean
  accent?: boolean
  emphasis?: boolean
  caption?: ReactNode
}

interface DetailCardProps {
  rows: DetailRowSpec[]
  dataTestId?: string
}

const DetailCard = ({ rows, dataTestId = 'detail-card' }: DetailCardProps) => (
  <dl
    className={styles.card}
    data-testid={dataTestId}
  >
    {rows.map(
      (
        {
          label,
          value,
          mono = false,
          accent = false,
          emphasis = false,
          caption,
        },
        index,
      ) => (
        <div
          className={`${styles.row} ${emphasis ? styles.emphasis : ''}`}
          key={`${label}-${index}`}
        >
          <dt className={styles.label}>{label}</dt>
          <dd
            className={`${mono ? styles.valueMono : styles.value} ${accent ? styles.accent : ''}`}
          >
            {value}
            {caption !== undefined && (
              <span className={styles.caption}>{caption}</span>
            )}
          </dd>
        </div>
      ),
    )}
  </dl>
)

export type { DetailRowSpec }
export default DetailCard
