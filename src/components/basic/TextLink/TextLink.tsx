import styles from './TextLink.module.css'

interface TextLinkProps {
  label: string
  onClick: () => void
  dataTestId?: string
}

const TextLink = ({
  label,
  onClick,
  dataTestId = 'text-link',
}: TextLinkProps) => (
  <button
    type="button"
    className={styles.link}
    onClick={onClick}
    data-testid={dataTestId}
  >
    {label}
  </button>
)

export default TextLink
