import styles from './Seg.module.css'

interface SegProps {
  value: string
  options: Array<string | [string, string]>
  onChange: (value: string) => void
  compact?: boolean
}

// Segmented control from the design system.
const Seg = ({ value, options, onChange, compact = false }: SegProps) => {
  return (
    <div
      className={compact ? `${styles.seg} ${styles.compact}` : styles.seg}
      data-testid="seg"
    >
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o]
        return (
          <button
            key={v}
            className={`${styles.item} ${value === v ? styles.on : ''}`}
            onClick={() => onChange(v)}
            type="button"
            aria-pressed={value === v}
          >
            {l}
          </button>
        )
      })}
    </div>
  )
}

export default Seg
