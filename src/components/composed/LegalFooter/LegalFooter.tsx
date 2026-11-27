import styles from './LegalFooter.module.css'

interface LegalFooterProps {
  termsUrl: string
  privacyUrl: string
}

const LegalFooter = ({ termsUrl, privacyUrl }: LegalFooterProps) => (
  <p
    className={styles.text}
    data-testid="legal-footer"
  >
    By continuing, you agree to the{' '}
    <a
      className={styles.link}
      href={termsUrl}
      target="_blank"
      rel="noreferrer"
    >
      Terms
    </a>{' '}
    and{' '}
    <a
      className={styles.link}
      href={privacyUrl}
      target="_blank"
      rel="noreferrer"
    >
      Privacy Policy
    </a>
    .
  </p>
)

export default LegalFooter
