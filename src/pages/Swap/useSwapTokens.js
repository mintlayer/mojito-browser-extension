import { useContext, useEffect, useState } from 'react'

import { MintlayerContext, SettingsContext } from '@Contexts'
import { useExchangeRates, useTokenPrices } from '@Hooks'
import { Mintlayer, PriceFeed } from '@APIs'
import { Swap, TransactionAmounts } from '@Helpers'
import { AppInfo } from '@Constants'
import { badgeOfAsset } from '../../components/basic/TokenBadge/TokenBadge'

const useSwapTokens = (query) => {
  const { networkType } = useContext(SettingsContext)
  const { balance, tokenBalances, dexTokensData } = useContext(MintlayerContext)
  const { exchangeRate: mlRate } = useExchangeRates('ml', 'usd')
  const { tokenPrices } = useTokenPrices()
  const [found, setFound] = useState([])
  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET
  const priced = (price) => (isTestnet ? 0 : Number(price) || 0)

  const token = ({ id, symbol, decimals }) => ({
    key: id,
    id,
    symbol: symbol || null,
    decimals,
    balance: Number(tokenBalances?.[id]?.balance) || 0,
    price: symbol ? priced(tokenPrices?.[PriceFeed.toFeedTicker(symbol)]) : 0,
  })

  const listed = (dexTokensData || [])
    .filter((item) =>
      TransactionAmounts.isValidDecimals(item.number_of_decimals),
    )
    .map((item) =>
      token({
        id: item.token_id,
        symbol: item.symbol,
        decimals: item.number_of_decimals,
      }),
    )
  const known = new Set(listed.map((item) => item.key))
  const held = Object.entries(tokenBalances || {}).flatMap(([id, item]) => {
    const decimals = item?.token_info?.number_of_decimals
    return known.has(id) || !TransactionAmounts.isValidDecimals(decimals)
      ? []
      : [token({ id, decimals })]
  })
  held.forEach((item) => known.add(item.key))
  const looked = found.filter((item) => !known.has(item.id)).map(token)

  const tokens = [
    {
      key: Swap.COIN,
      id: null,
      symbol: isTestnet ? 'TML' : 'ML',
      decimals: AppInfo.ML_DECIMALS,
      balance: Number(balance) || 0,
      price: priced(mlRate),
    },
    ...listed,
    ...held,
    ...looked,
  ].map((item) => {
    const name = Swap.nameOf(item)
    return {
      ...item,
      name,
      unlisted: !item.symbol,
      badge: badgeOfAsset({
        symbol: name,
        type: item.key === Swap.COIN ? 'coin' : 'token',
      }),
    }
  })

  const wanted = query.trim()
  const lookUp =
    Swap.looksLikeTokenId(wanted, isTestnet) &&
    !tokens.some((item) => item.key === wanted)

  useEffect(() => {
    if (!lookUp) return undefined
    let current = true
    Mintlayer.getTokenById(wanted).then(
      (info) => {
        if (
          !current ||
          !TransactionAmounts.isValidDecimals(info?.number_of_decimals)
        ) {
          return
        }
        setFound((list) => [
          ...list,
          { id: wanted, decimals: info.number_of_decimals },
        ])
      },
      () => {},
    )
    return () => {
      current = false
    }
  }, [lookUp, wanted])

  const tokenOf = (key) => tokens.find((item) => item.key === key) ?? null

  return { tokens, tokenOf, isTestnet }
}

export default useSwapTokens
