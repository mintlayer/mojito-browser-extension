import { useContext } from 'react'
import { useParams } from 'react-router'

import { DetailCard, ScreenTitle, SecurityNote } from '@ComposedComponents'
import { MiniAction, PageWrapper, TxStatusPill } from '@BasicComponents'
import { MintlayerContext, SettingsContext } from '@Contexts'
import {
  useBtcWalletInfo,
  useCopyFeedback,
  useExchangeRates,
  useHiddenBalances,
} from '@Hooks'
import { BTC, ML, Portfolio, TransactionDetail, Transactions } from '@Helpers'
import { AppInfo } from '@Constants'

import styles from './TransactionPage.module.css'

const COPIED_MS = 1500
const PLACEHOLDER_TITLE = 'Transaction'
const LOOKING = 'Looking up your wallet…'
const GONE = 'This transaction is no longer in your wallet’s history.'

const TransactionPage = () => {
  const { chain, txid } = useParams()
  const { networkType } = useContext(SettingsContext)
  const {
    transactions: mlTransactions,
    tokenBalances,
    tokenMap,
    fetchingTransactions: mlFetching,
  } = useContext(MintlayerContext)
  const btcInfo = useBtcWalletInfo()
  const { exchangeRate: btcRate } = useExchangeRates('btc', 'usd')
  const { exchangeRate: mlRate } = useExchangeRates('ml', 'usd')
  const { hidden } = useHiddenBalances()
  const { copied, copy: copyText } = useCopyFeedback(COPIED_MS)

  const isBtc = chain === 'Bitcoin'
  const isMl = chain === 'Mintlayer'
  const list = isBtc ? btcInfo.transactions : isMl ? mlTransactions : null
  const tx = list?.find((candidate) => candidate.txid === txid) ?? null

  if (!tx) {
    const fetching = isBtc ? btcInfo.fetchingTransactions : isMl && mlFetching
    return (
      <PageWrapper className={styles.pageWrapper}>
        <div
          className={styles.page}
          data-testid="transaction-page"
        >
          <div className={styles.gutter}>
            <ScreenTitle title={PLACEHOLDER_TITLE} />
          </div>
          <p
            className={styles.waiting}
            data-testid="transaction-missing"
          >
            {fetching ? LOOKING : GONE}
          </p>
        </div>
      </PageWrapper>
    )
  }

  const symbol = isBtc
    ? 'BTC'
    : Transactions.resolveTxSymbol(tx, tokenBalances, tokenMap)
  const decimals =
    tokenBalances?.[tx.token_id]?.token_info?.number_of_decimals ??
    AppInfo.ML_DECIMALS
  const tickerOf = (asset) =>
    Transactions.resolveTxSymbol(
      { token_id: asset.token_id },
      tokenBalances,
      tokenMap,
    )
  const detail = TransactionDetail.transactionDetail({
    tx,
    chain,
    symbol,
    places: isBtc ? AppInfo.BTC_DECIMALS : decimals,
    price: isBtc ? btcRate : mlRate,
    isTestnet: networkType === AppInfo.NETWORK_TYPES.TESTNET,
    tipHeight: btcInfo.currentBlockHeight,
    tickerOf,
  })
  const explorerUrl = isBtc
    ? BTC.getBtcTransactionLink(txid, networkType)
    : ML.getMlTransactionLink(txid, networkType)

  const copy = () => copyText(txid)

  const rows = [
    ...(detail.counterparty ? [{ ...detail.counterparty, mono: true }] : []),
    { label: 'Network', value: detail.network },
    ...(detail.fee
      ? [
          {
            label: 'Network fee',
            value: hidden ? Portfolio.MASK_WORTH : detail.fee,
          },
        ]
      : []),
    { label: 'Date', value: detail.date },
    { label: 'Confirmations', value: detail.confirmations },
    { label: 'TX ID', value: detail.txid, mono: true },
  ]

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.page}
        data-testid="transaction-page"
      >
        <div className={`${styles.scroll} ${styles.gutter}`}>
          <div className={styles.hero}>
            <ScreenTitle title={detail.title} />
            <TxStatusPill status={detail.status} />
            <p
              className={styles.amount}
              data-testid="transaction-amount"
            >
              {hidden ? Portfolio.MASK_AMOUNT : detail.amount}
            </p>
            {detail.swappedFor && (
              <p
                className={styles.amount}
                data-testid="transaction-swapped-for"
              >
                {hidden ? Portfolio.MASK_AMOUNT : detail.swappedFor}
              </p>
            )}
            {detail.fiat && (
              <p
                className={styles.fiat}
                data-testid="transaction-fiat"
              >
                {hidden ? Portfolio.MASK_WORTH : detail.fiat}
              </p>
            )}
          </div>

          <DetailCard rows={rows} />

          <div className={styles.actions}>
            <MiniAction
              icon="copy"
              label={copied ? 'Copied' : 'Copy TX ID'}
              stroke={1.8}
              onClick={copy}
              dataTestId="transaction-copy"
            />
            <MiniAction
              icon="arrow_up_right"
              label="Explorer"
              stroke={2}
              href={explorerUrl}
              dataTestId="transaction-explorer"
            />
          </div>

          <div className={styles.note}>
            <SecurityNote
              icon="info"
              text={detail.note}
            />
          </div>
        </div>
      </div>
    </PageWrapper>
  )
}

export default TransactionPage
