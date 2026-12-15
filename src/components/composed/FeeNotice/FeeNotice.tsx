import styles from './FeeNotice.module.css'

interface FeeNoticeProps {
  fee: string
  notice: string
  feeTestId: string
  noticeTestId: string
  noticeId?: string
  centered?: boolean
}

const FeeNotice = ({
  fee,
  notice,
  feeTestId,
  noticeTestId,
  noticeId,
  centered = false,
}: FeeNoticeProps) => {
  const align = centered ? styles.centered : ''
  return (
    <>
      <p
        className={`${styles.fee} ${align}`}
        aria-live="polite"
        data-testid={feeTestId}
      >
        Network fee {fee}
      </p>
      <p
        id={noticeId}
        className={`${styles.notice} ${align}`}
        role={notice ? 'alert' : undefined}
        data-testid={noticeTestId}
      >
        {notice}
      </p>
    </>
  )
}

export default FeeNotice
