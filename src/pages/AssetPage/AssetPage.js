import { useContext, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import {
  CopyButton,
  DetailCard,
  HoldingHero,
  LockedEntry,
  ScreenTitle,
  TxRow,
} from '@ComposedComponents'
import { MintlayerContext, SettingsContext } from '@Contexts'
import { Button, Icon, NetworkBadge, PageWrapper, Tag } from '@BasicComponents'
import { badgeOfAsset } from '../../components/basic/TokenBadge/TokenBadge'
import {
  useBtcWalletInfo,
  useExchangeRates,
  useHiddenBalances,
  useMlWalletInfo,
  useOneDayAgoExchangeRates,
  useTokenPrices,
} from '@Hooks'
import {
  Holding,
  Locks,
  ML,
  NumbersHelper,
  Portfolio,
  Transactions,
} from '@Helpers'
import { PriceFeed } from '@APIs'
import { AppInfo } from '@Constants'

import styles from './AssetPage.module.css'

const GONE = 'This wallet no longer holds it.'
const LOOKING = 'Looking up your wallet…'

const AssetPage = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { networkType } = useContext(SettingsContext)
  const {
    tokenBalances,
    lockedBalance,
    lockedUtxos,
    transactions: mlTransactions,
    currentHeight,
    fetchingTokens,
  } = useContext(MintlayerContext)
  const { hidden } = useHiddenBalances()
  const [now] = useState(() => Math.floor(Date.now() / 1000))

  const isBtc = id === 'Bitcoin'
  const isMl = id === 'Mintlayer'
  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET

  const btcInfo = useBtcWalletInfo()
  const mlInfo = useMlWalletInfo(id)
  const { exchangeRate: btcRate } = useExchangeRates('btc', 'usd')
  const { exchangeRate: mlRate } = useExchangeRates('ml', 'usd')
  const { yesterdayExchangeRate: btcYesterday } = useOneDayAgoExchangeRates(
    'btc',
    'usd',
  )
  const { yesterdayExchangeRate: mlYesterday } = useOneDayAgoExchangeRates(
    'ml',
    'usd',
  )
  const { tokenPrices } = useTokenPrices()

  const token = isBtc || isMl ? null : (tokenBalances?.[id] ?? null)
  const ticker = token?.token_info?.token_ticker?.string
  const tokenPrice = ticker
    ? tokenPrices?.[PriceFeed.toFeedTicker(ticker)]
    : undefined

  const detail = Holding.holdingDetail({
    id,
    amount:
      NumbersHelper.floatStringToNumber(
        (isBtc ? btcInfo.balance : mlInfo.balance) ?? 0,
      ) || 0,
    token,
    price: isBtc ? btcRate : isMl ? mlRate : tokenPrice,
    yesterdayPrice: isBtc ? btcYesterday : isMl ? mlYesterday : undefined,
    isTestnet,
  })

  if (!detail) {
    return (
      <PageWrapper className={styles.pageWrapper}>
        <div
          className={styles.page}
          data-testid="asset-page"
        >
          <p
            className={styles.waiting}
            data-testid="asset-missing"
          >
            {fetchingTokens ? LOOKING : GONE}
          </p>
        </div>
      </PageWrapper>
    )
  }

  const locks = isMl
    ? Locks.lockSummary(
        Locks.activeLocks(
          lockedUtxos || [],
          mlTransactions || [],
          currentHeight,
        ),
        now,
      )
    : null
  const activity = (
    (isBtc ? btcInfo.transactions : mlInfo.transactions) || []
  ).map((tx) => {
    const t = Transactions.adaptDesignTx(tx, detail.symbol, detail.chain)
    const path = Transactions.transactionPath(t)
    return { ...t, hidden, onClick: path ? () => navigate(path) : undefined }
  })

  const identity =
    detail.type === 'token' ? (
      <>
        {ML.formatAddress(id, 24)}
        <CopyButton content={id} />
      </>
    ) : (
      detail.identity.value
    )

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.page}
        data-testid="asset-page"
      >
        <div className={styles.scroll}>
          <div className={styles.gutter}>
            <div className={styles.title}>
              <ScreenTitle
                title={detail.name}
                trailing={
                  <>
                    {detail.type === 'token' && <Tag c="grey">Token</Tag>}
                    <NetworkBadge isTestnet={isTestnet} />
                  </>
                }
              />
            </div>
            <HoldingHero
              badge={badgeOfAsset(detail)}
              balance={detail.balance}
              symbol={detail.symbol}
              worth={detail.worth}
              change={detail.change}
              hidden={hidden}
            />

            <div className={styles.actions}>
              <Button
                extraStyleClasses={[styles.action]}
                onClickHandle={() =>
                  navigate('/send', { state: { asset: id } })
                }
                dataTestId="asset-send"
              >
                Send
                <Icon
                  name="arrow_up"
                  size={17}
                  stroke={2.1}
                />
              </Button>
              <Button
                alternate
                extraStyleClasses={[styles.action]}
                onClickHandle={() =>
                  navigate('/receive', { state: { chain: detail.chain } })
                }
                dataTestId="asset-receive"
              >
                Receive
                <Icon
                  name="arrow_dn"
                  size={17}
                  stroke={2.1}
                />
              </Button>
            </div>

            {locks && (
              <div className={styles.locked}>
                <LockedEntry
                  title={`${
                    hidden
                      ? Portfolio.MASK_AMOUNT
                      : Portfolio.formatExactDigits(
                          lockedBalance,
                          AppInfo.ML_DECIMALS,
                        )
                  } ML locked`}
                  caption={`${locks.count} ${
                    locks.count === 1 ? 'lock' : 'locks'
                  } · next unlock in ${locks.next}`}
                  onClick={() => navigate('/wallet/Mintlayer/locked-balance')}
                />
              </div>
            )}

            <div className={styles.meta}>
              <DetailCard
                rows={[
                  { label: 'Price', value: detail.price },
                  { label: 'Network', value: detail.network },
                  {
                    label: detail.identity.label,
                    value: identity,
                    mono: true,
                  },
                ]}
              />
            </div>

            <p className={styles.label}>Activity</p>
          </div>

          {activity.length ? (
            <div className={styles.list}>
              {activity.map((t, i) => (
                <TxRow
                  key={`${t.hash}-${i}`}
                  t={t}
                />
              ))}
            </div>
          ) : (
            <p className={`${styles.gutter} ${styles.empty}`}>
              No {detail.symbol} transactions yet.
            </p>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}

export default AssetPage
