import { useState } from 'react'

import { Mnemonic } from '@Helpers'
import { SeedWordGrid, StepScreen, WordBank } from '@ComposedComponents'
import type { SeedCell } from '../../composed/SeedWordGrid/SeedWordGrid'

import styles from './WalletSetup.module.css'

interface ConfirmPhraseStepProps {
  words: string[]
  wordList: string[]
  total: number
  current: number
  onDone: () => void
}

const WRONG_WORDS = 'Those words are not the ones in your phrase.'

const ConfirmPhraseStep = ({
  words,
  wordList,
  total,
  current,
  onDone,
}: ConfirmPhraseStepProps) => {
  const [{ gaps, bank }] = useState(() =>
    Mnemonic.buildPhraseChallenge(words, wordList),
  )
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [error, setError] = useState('')

  const nextGap = gaps.find((gap: number) => answers[gap] === undefined)
  const complete = nextGap === undefined

  const place = (word: string) => {
    if (nextGap === undefined) return
    setAnswers({ ...answers, [nextGap]: word })
    setError('')
  }

  const takeBack = (gap: number) => {
    const rest = { ...answers }
    delete rest[gap]
    setAnswers(rest)
    setError('')
  }

  const handleConfirm = () => {
    if (!gaps.every((gap: number) => answers[gap] === words[gap])) {
      setError(WRONG_WORDS)
      return
    }
    onDone()
  }

  const cells: SeedCell[] = words.map((word, index) => {
    if (!gaps.includes(index)) return { word }
    const answer = answers[index]
    return {
      word: answer ?? null,
      slot: true,
      onClick: answer === undefined ? undefined : () => takeBack(index),
    }
  })

  return (
    <StepScreen
      total={total}
      current={current}
      title="Confirm your phrase"
      subtitle="Tap the missing words to fill the gaps."
      actionLabel="Continue"
      actionDisabled={!complete}
      onSubmit={handleConfirm}
      dataTestId="confirm-phrase-step"
    >
      <div className={styles.grid}>
        <SeedWordGrid cells={cells} />
      </div>
      <div className={styles.bank}>
        <p
          className={`${styles.message} ${styles.center} ${styles.danger}`}
          role="alert"
          data-testid="confirm-phrase-error"
        >
          {error}
        </p>
        <div className={styles.chips}>
          <WordBank
            words={bank}
            used={Object.values(answers)}
            onPick={place}
          />
        </div>
      </div>
    </StepScreen>
  )
}

export default ConfirmPhraseStep
