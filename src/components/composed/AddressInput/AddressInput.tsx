import { MiniAction } from '@BasicComponents'

import styles from './AddressInput.module.css'

interface AddressInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  message: string | null
  pasteTestId: string
  errorTestId: string
}

const AddressInput = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  message,
  pasteTestId,
  errorTestId,
}: AddressInputProps) => {
  const paste = () =>
    navigator.clipboard
      .readText()
      .then((text) => onChange(text.trim()))
      .catch(() => {})

  return (
    <>
      <label
        className={styles.label}
        htmlFor={id}
      >
        {label}
      </label>
      <textarea
        id={id}
        className={`${styles.address} ${message ? styles.invalid : ''}`}
        aria-invalid={Boolean(message)}
        aria-describedby={message ? `${id}-error` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={2}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        data-testid={id}
      />

      <div className={styles.actions}>
        <MiniAction
          icon="copy"
          label="Paste"
          stroke={1.8}
          onClick={paste}
          dataTestId={pasteTestId}
        />
      </div>

      <p
        id={`${id}-error`}
        className={styles.error}
        role={message ? 'alert' : undefined}
        data-testid={errorTestId}
      >
        {message}
      </p>
    </>
  )
}

export default AddressInput
