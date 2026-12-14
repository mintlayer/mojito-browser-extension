import { useParams } from 'react-router'

import { TransactionView } from '@ContainerComponents'
import { PageWrapper } from '@BasicComponents'

import styles from './TransactionPage.module.css'

const TransactionPage = () => {
  const { chain, txid } = useParams()

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.page}
        data-testid="transaction-page"
      >
        <TransactionView
          chain={chain}
          txid={txid}
        />
      </div>
    </PageWrapper>
  )
}

export default TransactionPage
