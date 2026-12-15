import { useState, useContext } from 'react'
import { useNavigate } from 'react-router'

import { TxRow } from '@ComposedComponents'
import { TransactionView } from '@ContainerComponents'
import { PageWrapper, Seg, Eyebrow, NetworkBadge } from '@BasicComponents'
import { useBtcWalletInfo, useWideView } from '@Hooks'
import { MintlayerContext, SettingsContext } from '@Contexts'
import { Transactions } from '@Helpers'
import { AppInfo } from '@Constants'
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
  const [picked, setPicked] = useState(null)
  const navigate = useNavigate()
  const wide = useWideView()
  const { networkType } = useContext(SettingsContext)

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
  const pending = list.filter((t) => t.status !== 'Confirmed')
  const history = list.filter((t) => t.status === 'Confirmed')
  const openable = [...pending, ...history].filter(transactionPath)
  const selected = wide
    ? (openable.find((t) => transactionPath(t) === picked) ?? openable[0])
    : undefined
  const openOf = (t) => {
    const path = transactionPath(t)
    if (!path) return undefined
    return wide ? () => setPicked(path) : () => navigate(path)
  }
  const rowOf = (t, i) => (
    <div
      key={i}
      className={t === selected ? styles.selected : styles.row}
    >
      <TxRow t={{ ...t, onClick: openOf(t) }} />
    </div>
  )

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.page}
        data-testid="activity-page"
      >
        <div className={styles.list}>
          <div className={styles.header}>
            <div className={styles.heading}>
              <span className={styles.title}>Activity</span>
              <span className={styles.network}>
                <NetworkBadge
                  isTestnet={networkType === AppInfo.NETWORK_TYPES.TESTNET}
                />
              </span>
            </div>
            <Seg
              value={filter}
              options={['All', 'BTC', 'ML']}
              onChange={setFilter}
            />
          </div>

          <div className={styles.rows}>
            {pending.length > 0 && (
              <>
                <Eyebrow>Pending</Eyebrow>
                <div className={`${styles.card} ${styles.pendingCard}`}>
                  {pending.map(rowOf)}
                </div>
              </>
            )}

            <Eyebrow>History</Eyebrow>
            <div className={styles.card}>
              {history.length ? (
                history.map(rowOf)
              ) : (
                <div className={styles.empty}>
                  No transactions — activity on the selected network shows here.
                </div>
              )}
            </div>
          </div>
        </div>

        {selected && (
          <div
            className={styles.detail}
            data-testid="activity-detail"
          >
            <TransactionView
              key={transactionPath(selected)}
              chain={selected.chain}
              txid={selected.hash}
            />
          </div>
        )}
      </div>
    </PageWrapper>
  )
}

export default ActivityPage
