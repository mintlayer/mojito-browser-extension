import { Button, Icon } from '@BasicComponents'

import SeedWordGrid, { wordCells } from '../SeedWordGrid/SeedWordGrid'

import styles from './SeedPhrasePanel.module.css'

interface SeedPhrasePanelProps {
  words: string[]
  revealed: boolean
  onReveal: () => void
  placeholderCount?: number
}

const maskFor = (count: number) =>
  Array.from({ length: count }, (_, index) => '•'.repeat(4 + (index % 4)))

const SeedPhrasePanel = ({
  words,
  revealed,
  onReveal,
  placeholderCount = 12,
}: SeedPhrasePanelProps) => {
  const ready = words.length > 0
  const shown =
    revealed && ready ? words : maskFor(words.length || placeholderCount)

  return (
    <div
      className={styles.panel}
      data-testid="seed-phrase-panel"
    >
      <div aria-hidden={!revealed || undefined}>
        <SeedWordGrid cells={wordCells(shown)} />
      </div>
      {!revealed && (
        <div className={styles.veil}>
          <Icon
            name="eye_off"
            size={26}
            color="var(--mo-accent)"
            className={styles.veilIcon}
          />
          <p className={styles.warning}>
            Make sure nobody is watching your screen.
          </p>
          <Button
            onClickHandle={onReveal}
            disabled={!ready}
            extraStyleClasses={[styles.reveal]}
            dataTestId="seed-phrase-reveal"
          >
            Reveal phrase
          </Button>
        </div>
      )}
    </div>
  )
}

export default SeedPhrasePanel
