/* eslint-disable max-params */
import { useContext, useState, useEffect } from 'react'
import { useNavigate } from 'react-router'

import {
  AccountHeader,
  BalanceSummary,
  BeSheet,
  PopUp,
  AddWallet,
  TxRow,
  AssetRow,
} from '@ComposedComponents'
import { Wallet } from '@ContainerComponents'
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { Account as AccountEntity } from '@Entities'

import {
  useExchangeRates,
  useBtcWalletInfo,
  useMlWalletInfo,
  useOneDayAgoExchangeRates,
  useTokenPrices,
} from '@Hooks'
import useOneDayAgoHist from 'src/hooks/UseOneDayAgoHist/useOneDayAgoHist'
import { NumbersHelper, ObjectHelpers, BTC, Transactions } from '@Helpers'
import { PriceFeed } from '@APIs'
import { LocalStorageService } from '@Storage'
import { avatarVariantOf } from '../../components/basic/WalletAvatar/WalletAvatar'

import {
  ActionTile,
  Icon,
  ListRow,
  PageWrapper,
  TabSwitch,
} from '@BasicComponents'
const { adaptDesignTx, resolveTxSymbol } = Transactions

import { AppInfo } from '@Constants'

import styles from './Dashboard.module.css'

const RECENT_ACTIVITY_LIMIT = 10

const DashboardPage = () => {
  const { addresses, accountName, accountID } = useContext(AccountContext)
  const { networkType } = useContext(SettingsContext)

  const [openConnectConfirmation, setOpenConnectConfirmation] = useState(false)
  // The Send quick action no longer hardcodes the ML flow —
  // it opens a chain chooser (Bitcoin send uses its own BTC flow).
  const [sendChainSheetOpen, setSendChainSheetOpen] = useState(false)
  const [allowClosing, setAllowClosing] = useState(true)
  const [account, setAccount] = useState(null)
  const [hideBalance, setHideBalanceState] = useState(
    () => !!LocalStorageService.getItem(AppInfo.HIDE_BALANCES_KEY),
  )
  const setHideBalance = (hidden) => {
    LocalStorageService.setItem(AppInfo.HIDE_BALANCES_KEY, hidden)
    setHideBalanceState(hidden)
  }
  const [tab, setTab] = useState('assets')

  const [connectedWalletType, setConnectedWalletType] = useState('')
  const {
    balance: btcBalance,
    fetchingBalances: btcFetchingBalances,
    btcApiAvailable,
    transactions: btcTransactions,
  } = useBtcWalletInfo()
  const {
    balance: mlBalance,
    tokenBalances,
    fetchingBalances: mlFetchingBalances,
    fetchingTokens: mlFetchingTokens,
  } = useMlWalletInfo()
  const { transactions: mlAllTransactions, tokenMap } =
    useContext(MintlayerContext)
  const { exchangeRate: btcExchangeRate } = useExchangeRates('btc', 'usd')
  const { exchangeRate: mlExchangeRate } = useExchangeRates('ml', 'usd')
  const { yesterdayExchangeRate: btcYesterdayExchangeRate } =
    useOneDayAgoExchangeRates('btc', 'usd')
  const { yesterdayExchangeRate: mlYesterdayExchangeRate } =
    useOneDayAgoExchangeRates('ml', 'usd')
  const { historyRates: btcHistoryRates } = useOneDayAgoHist('btc', 'usd')
  const { historyRates: mlHistoryrates } = useOneDayAgoHist('ml', 'usd')
  const { tokenPrices } = useTokenPrices()

  // USD price for an on-chain token ticker (e.g. mlUSDT), or undefined when
  // the token is not covered by the price feed.
  const resolveTokenPrice = (onchainTicker) => {
    const feedTicker = PriceFeed.toFeedTicker(onchainTicker)
    return feedTicker != null ? tokenPrices[feedTicker] : undefined
  }
  const navigate = useNavigate()

  const yesterdayExchangeRateList = {
    btc: btcYesterdayExchangeRate,
    ml: mlYesterdayExchangeRate,
  }

  const cryptos = [
    {
      name: 'Bitcoin',
      symbol: 'BTC',
      balance: NumbersHelper.floatStringToNumber(btcBalance),
      exchangeRate: btcExchangeRate,
    },
    {
      name: 'Mintlayer',
      symbol: 'ML',
      balance: NumbersHelper.floatStringToNumber(mlBalance),
      exchangeRate: mlExchangeRate,
    },
  ]

  // Token fiat value: tokens have no yesterday snapshot (the price feed is
  // current-only), so they add to the displayed total but contribute zero
  // to the 24h change — they only shift its base.
  const tokenFiatTotal = BTC.getTokenFiatTotal(tokenBalances, resolveTokenPrice)

  const balancesResult = BTC.calculateBalances(
    cryptos,
    yesterdayExchangeRateList,
  )
  const { balanceDiffs } = balancesResult
  const { totalBalance, combinedProportionDiffs } = BTC.combineTotalBalances(
    balancesResult,
    tokenFiatTotal,
  )

  const stats = BTC.getStats(combinedProportionDiffs, balanceDiffs, networkType)
  const stat = (name) => stats.find((s) => s.name === name)?.value ?? 0

  const getCryptoList = (addresses, network, tokenBalances) => {
    if (!addresses) return []
    const cryptos = []
    const addCrypto = (
      name,
      symbol,
      balance,
      exchangeRate,
      change24h,
      historyRates,
      network,
      id,
      fetchingBalances,
      disabled = false,
    ) => {
      cryptos.push({
        id,
        name,
        symbol,
        balance: NumbersHelper.floatStringToNumber(balance),
        exchangeRate,
        change24h,
        historyRates,
        network,
        fetchingBalances,
        disabled,
        type: 'coin',
      })
    }

    const addToken = (
      ticker,
      balance,
      id,
      fetchingBalances,
      isPlaceholder,
      exchangeRate,
    ) => {
      cryptos.push({
        id,
        name: ticker,
        symbol: ticker,
        balance: NumbersHelper.floatStringToNumber(balance),
        exchangeRate,
        // Tokens have no 24h history source yet; the render mapping below
        // omits change24h, which keeps AssetRow's pill hidden instead of
        // showing a misleading 0.00%.
        change24h: undefined,
        historyRates: [],
        network: 'mintlayer',
        fetchingBalances,
        disabled: false,
        type: 'token',
        isPlaceholder,
      })
    }

    const btcAddress = addresses.btcAddresses
      ? BTC.getBtcAddressString(addresses.btcAddresses.btcReceivingAddresses[0])
      : false
    if (btcAddress) {
      // 24h change is only meaningful when yesterday's rate resolved.
      const change24h =
        network === AppInfo.NETWORK_TYPES.MAINNET &&
        combinedProportionDiffs.btc != null
          ? Number((combinedProportionDiffs.btc - 1) * 100).toFixed(2)
          : 0
      addCrypto(
        'Bitcoin',
        'BTC',
        btcBalance,
        btcExchangeRate,
        change24h,
        btcHistoryRates,
        'bitcoin',
        'Bitcoin',
        btcFetchingBalances,
        !btcApiAvailable,
      )
    }

    const currentMlAddresses = addresses.mlAddresses
    const mlAddress =
      currentMlAddresses &&
      currentMlAddresses.mlReceivingAddresses &&
      currentMlAddresses.mlReceivingAddresses[0]

    const isTokensEmpty = ObjectHelpers.isObjEmpty(tokenBalances)

    if (mlAddress) {
      const change24h =
        network === AppInfo.NETWORK_TYPES.MAINNET &&
        combinedProportionDiffs.ml != null
          ? Number((combinedProportionDiffs.ml - 1) * 100).toFixed(2)
          : 0
      addCrypto(
        'Mintlayer',
        'ML',
        mlBalance,
        mlExchangeRate,
        change24h,
        mlHistoryrates,
        'mintlayer',
        'Mintlayer',
        mlFetchingBalances,
      )
    }

    if (mlFetchingTokens && isTokensEmpty) {
      addToken('Token', 0, 'Mintlayer', mlFetchingTokens, true)
    }

    if (tokenBalances) {
      Object.keys(tokenBalances).forEach((token) => {
        const ticker = tokenBalances[token].token_info.token_ticker.string
        addToken(
          ticker,
          tokenBalances[token].balance,
          token,
          mlFetchingTokens,
          false,
          resolveTokenPrice(ticker),
        )
      })
    }

    return cryptos
  }

  const cryptoList = getCryptoList(addresses, networkType, tokenBalances)
  const coins = cryptoList.filter((c) => c.type === 'coin')
  const realTokens = cryptoList.filter(
    (c) => c.type === 'token' && !c.isPlaceholder,
  )
  const missingWalletTypes = AppInfo.walletTypes.filter(
    (walletType) =>
      !cryptoList.find((crypto) => crypto.name === walletType.name),
  )

  const coinAssets = coins
    .filter((c) => !c.isPlaceholder)
    .map((c) => ({
      id: c.id,
      name: c.name,
      symbol: c.symbol,
      // Wallet-owned classification — AssetRow's Token tag and native
      // branding key off this, never off the issuer-chosen ticker.
      type: 'coin',
      chain: c.network === 'bitcoin' ? 'Bitcoin' : 'Mintlayer',
      amount: c.balance || 0,
      // Testnet coins have no market value: no worth, no day's change.
      price:
        networkType === AppInfo.NETWORK_TYPES.TESTNET
          ? undefined
          : c.exchangeRate,
      change24h:
        networkType === AppInfo.NETWORK_TYPES.TESTNET
          ? undefined
          : Number(c.change24h) || 0,
      testnet: networkType === AppInfo.NETWORK_TYPES.TESTNET,
      hidden: hideBalance,
      disabled: c.disabled,
      onClick: c.disabled ? undefined : () => navigate('/asset/' + c.id),
    }))

  const onConnectItemClick = (walletType) => {
    setConnectedWalletType(walletType)
    setOpenConnectConfirmation(true)
    setAllowClosing(true)
  }

  const getCurrentAccount = async (accountID) => {
    const currentAccount = await AccountEntity.getAccount(accountID)
    return currentAccount
  }

  useEffect(() => {
    let cancelled = false
    getCurrentAccount(accountID)
      .then((account) => {
        if (!cancelled) {
          setAccount(account)
        }
      })
      .catch((e) => console.error('Failed to load current account:', e))
    return () => {
      cancelled = true
    }
  }, [accountID])

  // Activity: BTC + ML coin + token transactions (token tickers resolved
  // from the wallet's token data), newest first.
  const activityTxs = [
    ...(btcTransactions || []).map((t) => ({
      ...adaptDesignTx(t, 'BTC', 'Bitcoin'),
      _seq: t.date || 0,
    })),
    ...(mlAllTransactions || []).map((t) => ({
      ...adaptDesignTx(
        t,
        resolveTxSymbol(t, tokenBalances, tokenMap),
        'Mintlayer',
      ),
      _seq: t.date || 0,
    })),
  ]
    .sort((a, b) => b._seq - a._seq)
    .slice(0, RECENT_ACTIVITY_LIMIT)

  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET

  const tokenAssets = realTokens.map((c) => ({
    id: c.id,
    name: c.name,
    symbol: c.symbol,
    type: 'token',
    chain: 'Mintlayer',
    amount: c.balance || 0,
    price: isTestnet ? undefined : c.exchangeRate,
    decimals: tokenBalances[c.id].token_info.number_of_decimals,
    testnet: isTestnet,
    hidden: hideBalance,
    onClick: () => navigate('/asset/' + c.id),
  }))

  const balanceChange =
    !isTestnet && totalBalance > 0
      ? {
          percent: Number(stat('24h percent')) || 0,
          value: Number(stat('24h fiat')) || 0,
        }
      : null

  const avatarVariant = avatarVariantOf(accountID)

  const LIST_TABS = [
    { id: 'assets', label: 'Assets' },
    { id: 'activity', label: 'Activity' },
    { id: 'nfts', label: 'NFTs' },
  ]

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.page}
        data-testid="dashboard-page"
      >
        <div className={styles.gutter}>
          <AccountHeader
            name={accountName}
            isTestnet={isTestnet}
            hidden={hideBalance}
            avatarVariant={avatarVariant}
            onToggleHidden={() => setHideBalance(!hideBalance)}
          />
        </div>

        <div className={styles.scroll}>
          <div className={`${styles.gutter} ${styles.balance}`}>
            <BalanceSummary
              total={isTestnet ? null : totalBalance || 0}
              change={balanceChange}
              hidden={hideBalance}
            />
          </div>

          <div className={`${styles.gutter} ${styles.actions}`}>
            <ActionTile
              icon="arrow_up"
              label="Send"
              variant="filled"
              onClick={() => setSendChainSheetOpen(true)}
              dataTestId="quick-send"
            />
            <ActionTile
              icon="arrow_dn"
              label="Receive"
              onClick={() => navigate('/receive')}
            />
            <ActionTile
              icon="swap"
              label="Swap"
              onClick={() => navigate('/wallet/Mintlayer/order-swap')}
            />
            <ActionTile
              icon="stake"
              label="Stake"
              stroke={1.8}
              onClick={() => navigate('/staking')}
            />
          </div>

          <div className={`${styles.gutter} ${styles.tabs}`}>
            <TabSwitch
              options={LIST_TABS}
              selected={tab}
              onSelect={setTab}
            />
          </div>

          {tab === 'assets' && (
            <div
              className={styles.list}
              data-testid="crypto-list"
            >
              {[...coinAssets, ...tokenAssets].map((a) => (
                <AssetRow
                  key={a.id}
                  a={a}
                />
              ))}

              {missingWalletTypes.map((walletType) => (
                <ListRow
                  key={walletType.name}
                  dataTestId="connect-item"
                  badge={
                    <span className={styles.addBadge}>
                      <Icon
                        name="plus"
                        size={19}
                        stroke={2.1}
                      />
                    </span>
                  }
                  title={`Add ${walletType.name} wallet`}
                  caption="Connect it to this account"
                  mutedCaption
                  amount=""
                  onClick={() => onConnectItemClick(walletType)}
                />
              ))}

              {!coinAssets.length && !tokenAssets.length && (
                <div className={styles.empty}>No assets yet</div>
              )}
            </div>
          )}

          {tab === 'activity' && (
            <div className={styles.list}>
              <div className={styles.tabHeader}>
                <span
                  className={styles.seeAll}
                  onClick={() => navigate('/activity')}
                  data-testid="activity-see-all"
                >
                  See all →
                </span>
              </div>
              {activityTxs.length ? (
                activityTxs.map((t, i) => (
                  <TxRow
                    key={i}
                    t={{ ...t, hidden: hideBalance }}
                  />
                ))
              ) : (
                <div className={styles.empty}>No activity yet</div>
              )}
            </div>
          )}

          {tab === 'nfts' && (
            <div className={styles.list}>
              <div className={styles.tabHeader}>
                <span
                  className={styles.seeAll}
                  onClick={() => navigate('/wallet/Mintlayer/nft')}
                  data-testid="nft-see-all"
                >
                  See all →
                </span>
              </div>
              <Wallet.NftList />
            </div>
          )}
        </div>

        {openConnectConfirmation && (
          <PopUp
            setOpen={setOpenConnectConfirmation}
            allowClosing={allowClosing}
          >
            <AddWallet
              account={account}
              walletType={connectedWalletType}
              setAllowClosing={setAllowClosing}
              setOpenConnectConfirmation={setOpenConnectConfirmation}
            />
          </PopUp>
        )}
      </div>
      <BeSheet
        open={sendChainSheetOpen}
        onClose={() => setSendChainSheetOpen(false)}
        title="Send"
      >
        <div className={styles.sendChainOptions}>
          <button
            className={styles.sendChainOption}
            onClick={() => {
              setSendChainSheetOpen(false)
              navigate('/wallet/Mintlayer/send-ml-transaction')
            }}
          >
            <span className={styles.sendChainName}>Mintlayer</span>
            <span className={styles.sendChainHint}>ML and tokens</span>
          </button>
          <button
            className={styles.sendChainOption}
            onClick={() => {
              setSendChainSheetOpen(false)
              navigate('/wallet/Bitcoin/send-btc-transaction')
            }}
          >
            <span className={styles.sendChainName}>Bitcoin</span>
            <span className={styles.sendChainHint}>BTC</span>
          </button>
        </div>
      </BeSheet>
    </PageWrapper>
  )
}

export default DashboardPage
