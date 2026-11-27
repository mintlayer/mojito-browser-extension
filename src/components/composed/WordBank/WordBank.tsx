import { Chip } from '@BasicComponents'

import styles from './WordBank.module.css'

interface WordBankProps {
  words: string[]
  used: string[]
  onPick: (word: string) => void
}

const WordBank = ({ words, used, onPick }: WordBankProps) => (
  <div
    className={styles.bank}
    data-testid="word-bank"
  >
    {words.map((word) => (
      <Chip
        key={word}
        label={word}
        disabled={used.includes(word)}
        onClick={() => onPick(word)}
        dataTestId="word-bank-chip"
      />
    ))}
  </div>
)

export default WordBank
