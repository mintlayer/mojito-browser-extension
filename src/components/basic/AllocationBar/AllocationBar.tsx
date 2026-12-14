import styles from './AllocationBar.module.css'

interface Slice {
  id: string
  label: string
  share: number
  percent: string
}

interface AllocationBarProps {
  slices: Slice[]
  hidden?: boolean
}

const TOKEN_COLORS = [
  'var(--mo-chain-ml-light)',
  'var(--mo-ink-400)',
  'var(--mo-ink-200)',
]

const COIN_COLORS: Record<string, string> = {
  Bitcoin: 'var(--mo-chain-btc)',
  Mintlayer: 'var(--mo-chain-ml)',
}

const colorsOf = (slices: Slice[]) => {
  let token = 0
  return slices.map(
    ({ id }) => COIN_COLORS[id] ?? TOKEN_COLORS[token++ % TOKEN_COLORS.length],
  )
}

const AllocationBar = ({ slices, hidden = false }: AllocationBarProps) => {
  const colors = colorsOf(slices)

  return (
    <div
      className={styles.allocation}
      data-testid="allocation"
    >
      <span className={styles.title}>Allocation</span>
      <div className={styles.bar}>
        {slices.map(({ id, share }, index) => (
          <span
            key={id}
            className={styles.segment}
            style={{ flexGrow: share, background: colors[index] }}
            data-testid="allocation-segment"
          />
        ))}
      </div>
      <ul className={styles.legend}>
        {slices.map(({ id, label, percent }, index) => (
          <li
            key={id}
            className={styles.item}
          >
            <span
              className={styles.dot}
              style={{ background: colors[index] }}
            />
            <span className={styles.label}>{label}</span>
            {!hidden && <span className={styles.percent}>{percent}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default AllocationBar
