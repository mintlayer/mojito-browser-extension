import { useContext } from 'react'

import { MintlayerContext, SettingsContext } from '@Contexts'
import { useBtcWalletInfo, useExchangeRates, useTokenPrices } from '@Hooks'
import { NumbersHelper, Portfolio } from '@Helpers'
import { PriceFeed } from '@APIs'
import { AppInfo } from '@Constants'
import { badgeOfAsset } from '../../components/basic/TokenBadge/TokenBadge'

const CAPTION_PLACES = 4

const useSendAssets = () => {
  const { networkType } = useContext(SettingsContext)
  const { balance: mlBalance, tokenBalances } = useContext(MintlayerContext)
  const { balance: btcBalance } = useBtcWalletInfo()
  const { exchangeRate: btcRate } = useExchangeRates('btc', 'usd')
  const { exchangeRate: mlRate } = useExchangeRates('ml', 'usd')
  const { tokenPrices } = useTokenPrices()
  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET
  const priced = (price) => (isTestnet ? 0 : Number(price) || 0)

  const coin = ({ id, symbol, balance, price, decimals }) => ({
    id,
    symbol,
    type: 'coin',
    chain: id,
    balance,
    decimals,
    price: priced(price),
  })

  const tokens = Object.entries(tokenBalances || {}).flatMap(([id, token]) => {
    const ticker = token?.token_info?.token_ticker?.string
    if (!ticker) return []
    const decimals = token.token_info.number_of_decimals
    return [
      {
        id,
        symbol: ticker,
        type: 'token',
        chain: 'Mintlayer',
        balance: Number(token.balance) || 0,
        decimals: Number.isInteger(decimals) ? decimals : AppInfo.ML_DECIMALS,
        price: priced(tokenPrices?.[PriceFeed.toFeedTicker(ticker)]),
      },
    ]
  })

  const assets = [
    coin({
      id: 'Bitcoin',
      symbol: 'BTC',
      balance: NumbersHelper.floatStringToNumber(btcBalance ?? 0) || 0,
      price: btcRate,
      decimals: AppInfo.BTC_DECIMALS,
    }),
    coin({
      id: 'Mintlayer',
      symbol: 'ML',
      balance: Number(mlBalance) || 0,
      price: mlRate,
      decimals: AppInfo.ML_DECIMALS,
    }),
    ...tokens,
  ].map((asset) => ({
    ...asset,
    name: Portfolio.holdingName(
      asset.type === 'coin' ? asset.id : asset.symbol,
      isTestnet,
    ),
    caption: Portfolio.formatQuantity(
      asset.balance,
      Math.min(asset.decimals, CAPTION_PLACES),
      asset.symbol,
    ),
    badge: badgeOfAsset(asset),
  }))

  const assetOf = (id) =>
    assets.find((asset) => asset.id === id) ??
    assets.find((asset) => asset.id === 'Mintlayer')

  return { assets, assetOf, isTestnet, networkType }
}

export default useSendAssets
