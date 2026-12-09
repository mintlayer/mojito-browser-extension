import { ReactComponent as CopyIcon } from '@Assets/images/icon-copy.svg'
import { ReactComponent as SuccessIcon } from '@Assets/images/icon-success.svg'

import { useCopyFeedback } from '@Hooks'

import styles from './CopyButton.module.css'

const COPY_FEEDBACK_MS = 1200

const CopyButton = ({ content }) => {
  const { copied, copy } = useCopyFeedback(COPY_FEEDBACK_MS)

  const handleCopy = () => {
    if (content) copy(content)
  }

  return (
    <>
      <button
        className={styles.copyButton}
        onClick={handleCopy}
        type="button"
        data-testid="copy-btn"
        aria-label="Copy to clipboard"
      >
        {copied ? (
          <SuccessIcon data-testid="success-icon" />
        ) : (
          <CopyIcon data-testid="copy-icon" />
        )}
      </button>
      <span
        className={styles.status}
        role="status"
      >
        {copied ? 'Copied' : ''}
      </span>
    </>
  )
}

export default CopyButton
