import { useState } from 'react'

import { Mnemonic } from '@Helpers'
import { Chip, Seg, TextLink } from '@BasicComponents'
import { SeedInputGrid, StepScreen } from '@ComposedComponents'

import styles from './WalletSetup.module.css'

interface EnterPhraseStepProps {
  wordList: string[]
  validateMnemonicFn: (mnemonic: string) => boolean
  total: number
  current: number
  initialWords?: string[]
  onDone: (words: string[]) => void
  onUseBackup?: () => void
}

const LENGTH_OPTIONS: [string, string][] = Mnemonic.SEED_LENGTHS.map(
  (length: number) => [String(length), `${length} words`],
)

const canReadClipboard = () =>
  typeof navigator !== 'undefined' && !!navigator.clipboard?.readText

const forgetClipboard = () => {
  navigator.clipboard?.writeText('').catch(() => undefined)
}

const EnterPhraseStep = ({
  wordList,
  validateMnemonicFn,
  total,
  current,
  initialWords,
  onDone,
  onUseBackup,
}: EnterPhraseStepProps) => {
  const [words, setWords] = useState<string[]>(
    () => initialWords ?? Mnemonic.blankPhrase(Mnemonic.SEED_LENGTHS[0]),
  )
  const [invalid, setInvalid] = useState<number[]>([])
  const [error, setError] = useState('')

  const clearCheck = () => {
    setInvalid([])
    setError('')
  }

  const handleLength = (value: string) => {
    setWords(Mnemonic.blankPhrase(Number(value)))
    clearCheck()
  }

  const fill = (phrase: string[], at: number, pasted: string[]) => {
    const target = Mnemonic.SEED_LENGTHS.find(
      (candidate: number) => candidate === pasted.length,
    )
    if (target !== undefined && target !== phrase.length) {
      setWords(Mnemonic.layOver(Mnemonic.blankPhrase(target), 0, pasted))
      return
    }
    setWords(Mnemonic.layOver(phrase, at, pasted))
  }

  const handleChangeWord = (index: number, text: string) => {
    clearCheck()
    const typed = Mnemonic.splitPhrase(text)
    if (typed.length > 1) {
      fill(words, index, typed)
      forgetClipboard()
      return
    }
    setWords(
      words.map((word, position) => (position === index ? text.trim() : word)),
    )
  }

  const handlePaste = async () => {
    let text = ''
    try {
      text = await navigator.clipboard.readText()
    } catch {
      return
    }
    const pasted = Mnemonic.splitPhrase(text)
    if (pasted.length === 0) return
    clearCheck()
    fill(words, 0, pasted)
    forgetClipboard()
  }

  const complete = words.every((word) => word.trim() !== '')

  const handleContinue = () => {
    const check = Mnemonic.checkPhrase(words, wordList, validateMnemonicFn)
    setInvalid(check.bad)
    setError(check.message)
    if (check.valid) onDone(words.map(Mnemonic.normaliseWord))
  }

  return (
    <StepScreen
      total={total}
      current={current}
      title="Enter recovery phrase"
      subtitle="Type or paste the words in the same order your wallet gave them."
      actionLabel="Continue"
      actionDisabled={!complete}
      onSubmit={handleContinue}
      afterAction={
        onUseBackup && (
          <TextLink
            label="Restore from a backup file instead"
            onClick={onUseBackup}
            dataTestId="restore-use-backup"
          />
        )
      }
      dataTestId="enter-phrase-step"
    >
      <div className={styles.controls}>
        <Seg
          value={String(words.length)}
          options={LENGTH_OPTIONS}
          onChange={handleLength}
        />
        {canReadClipboard() && (
          <Chip
            label="Paste"
            icon="copy"
            compact
            onClick={handlePaste}
            dataTestId="seed-paste"
          />
        )}
      </div>
      <div className={styles.inputGrid}>
        <SeedInputGrid
          words={words}
          invalid={invalid}
          onChangeWord={handleChangeWord}
        />
      </div>
      <p
        className={`${styles.message} ${styles.danger}`}
        role="alert"
        data-testid="enter-phrase-error"
      >
        {error}
      </p>
    </StepScreen>
  )
}

export default EnterPhraseStep
