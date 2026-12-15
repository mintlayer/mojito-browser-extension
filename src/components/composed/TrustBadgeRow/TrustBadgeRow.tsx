import styles from './TrustBadgeRow.module.css'

const BADGES = ['Non-custodial', 'Audited', 'Open source']

const TrustBadgeRow = () => (
  <div
    className={styles.row}
    data-testid="trust-badge-row"
  >
    <svg
      className={styles.shield}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6l8-3z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
    {BADGES.map((badge, index) => (
      <span
        key={badge}
        className={styles.badge}
      >
        {index > 0 && (
          <span
            className={styles.dot}
            aria-hidden="true"
          />
        )}
        <span className={styles.label}>{badge}</span>
      </span>
    ))}
  </div>
)

export default TrustBadgeRow
