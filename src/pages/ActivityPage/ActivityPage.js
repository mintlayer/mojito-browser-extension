import { useState, useContext } from 'react'
import { useNavigate } from 'react-router'

import { TxRow } from '@ComposedComponents'
import { PageWrapper, Seg, Eyebrow } from '@BasicComponents'
import { useBtcWalletInfo } from '@Hooks'
import { MintlayerContext } from '@Contexts'
import { Transactions } from '@Helpers'
const { activityOf, transactionPath } = Transactions

import styles from './ActivityPage.module.css'

/**
 * Activity screen from the design (doc/ be-settings.jsx ActivityScreenBE +
 * TxSheet). Real transactions — BTC, ML coin AND Mintlayer token activity
 * (token tickers resolved from the wallet's token data); the design's
 * confirmation counts and fiat-at-tx-time are mocked/partial — see
 * doc/server-requirements.md.
 */
const ActivityPage = () => {
  const [filter, setFilter] = useState('All')
  const navigate = useNavigate()

  const { transactions, tokenBalances, tokenMap } = useContext(MintlayerContext)
  const btcInfo = useBtcWalletInfo()

  const all = activityOf({
    btc: btcInfo.transactions,
    ml: transactions,
    tokenBalances,
    tokenMap,
  })

  const list = all.filter(
    (t) =>
      filter === 'All' ||
      (filter === 'BTC' ? t.chain === 'Bitcoin' : t.chain === 'Mintlayer'),
  )
  const openOf = (t) => {
    const path = transactionPath(t)
    return path ? () => navigate(path) : undefined
  }
  const pending = list.filter((t) => t.status !== 'Confirmed')
  const history = list.filter((t) => t.status === 'Confirmed')

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div className={styles.page}>
        <div className={styles.header}>
          <span className={styles.title}>Activity</span>
          <Seg
            value={filter}
            options={['All', 'BTC', 'ML']}
            onChange={setFilter}
          />
        </div>

        {pending.length > 0 && (
          <>
            <Eyebrow>Pending</Eyebrow>
            <div className={`${styles.card} ${styles.pendingCard}`}>
              {pending.map((t, i) => (
                <TxRow
                  key={i}
                  t={{ ...t, onClick: openOf(t) }}
                />
              ))}
            </div>
          </>
        )}

        <Eyebrow>History</Eyebrow>
        <div className={styles.card}>
          {history.length ? (
            history.map((t, i) => (
              <TxRow
                key={i}
                t={{ ...t, onClick: openOf(t) }}
              />
            ))
          ) : (
            <div className={styles.empty}>
              No transactions — activity on the selected network shows here.
            </div>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}

export default ActivityPage
