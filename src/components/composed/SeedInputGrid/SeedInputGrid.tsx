import { KeyboardEvent, useRef } from 'react'

import { SeedWordField } from '@BasicComponents'

import styles from './SeedInputGrid.module.css'

interface SeedInputGridProps {
  words: string[]
  invalid?: number[]
  onChangeWord: (index: number, text: string) => void
}

const SeedInputGrid = ({
  words,
  invalid = [],
  onChangeWord,
}: SeedInputGridProps) => {
  const fields = useRef<(HTMLInputElement | null)[]>([])

  const focusNext = (index: number) => {
    const next = fields.current[index + 1]
    if (next) {
      next.focus()
      return
    }
    fields.current[index]?.blur()
  }

  const handleKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    focusNext(index)
  }

  return (
    <div
      className={styles.grid}
      data-testid="seed-input-grid"
    >
      {words.map((word, index) => (
        <SeedWordField
          key={index}
          inputRef={(field) => {
            fields.current[index] = field
          }}
          position={index + 1}
          value={word}
          invalid={invalid.includes(index)}
          onChange={(text) => onChangeWord(index, text)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        />
      ))}
    </div>
  )
}

export default SeedInputGrid
