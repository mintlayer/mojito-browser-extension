import styles from './SeedWordGrid.module.css'

interface SeedCell {
  word: string | null
  slot?: boolean
  onClick?: () => void
}

interface SeedWordGridProps {
  cells: SeedCell[]
}

const EMPTY_SLOT = '—'

const cellClass = (cell: SeedCell) => {
  const filled = cell.word !== null
  return [
    styles.cell,
    cell.slot && (filled ? styles.filledSlot : styles.emptySlot),
    cell.onClick && styles.pressable,
  ]
    .filter(Boolean)
    .join(' ')
}

const SeedWordGrid = ({ cells }: SeedWordGridProps) => (
  <ol
    className={styles.grid}
    data-testid="seed-word-grid"
  >
    {cells.map((cell, index) => {
      const number = index + 1
      const content = (
        <>
          <span className={styles.number}>{number}</span>
          <span
            className={`${styles.word} ${cell.word === null ? styles.blank : ''}`}
          >
            {cell.word ?? EMPTY_SLOT}
          </span>
        </>
      )
      const label = cell.slot
        ? `Word ${number}, ${cell.word ?? 'missing'}`
        : undefined

      return (
        <li
          key={number}
          className={styles.item}
          data-testid="seed-word-cell"
        >
          {cell.onClick ? (
            <button
              type="button"
              className={cellClass(cell)}
              onClick={cell.onClick}
              aria-label={label}
            >
              {content}
            </button>
          ) : (
            <div
              className={cellClass(cell)}
              aria-label={label}
            >
              {content}
            </div>
          )}
        </li>
      )
    })}
  </ol>
)

const wordCells = (words: string[]): SeedCell[] =>
  words.map((word) => ({ word }))

export { wordCells }
export type { SeedCell }
export default SeedWordGrid
