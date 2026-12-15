import { ClipboardEvent, KeyboardEvent, Ref } from 'react'

import styles from './SeedWordField.module.css'

interface SeedWordFieldProps {
  position: number
  value: string
  invalid?: boolean
  inputRef?: Ref<HTMLInputElement>
  onChange: (text: string) => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  onPaste?: (event: ClipboardEvent<HTMLInputElement>) => void
}

const SeedWordField = ({
  position,
  value,
  invalid = false,
  inputRef,
  onChange,
  onKeyDown,
  onPaste,
}: SeedWordFieldProps) => (
  <label className={`${styles.field} ${invalid ? styles.invalid : ''}`}>
    <span className={styles.position}>{position}</span>
    <input
      ref={inputRef}
      className={styles.input}
      type="text"
      value={value}
      aria-label={`Word ${position}`}
      aria-invalid={invalid || undefined}
      autoCapitalize="none"
      autoCorrect="off"
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      data-testid="seed-word-input"
    />
  </label>
)

export default SeedWordField
