import {
  UNKNOWN_FIGURE,
  formatExactDigits,
  formatFiat,
  formatPercent,
  formatPrice,
  toneOfChange,
} from '../Portfolio/Portfolio'

const TOKEN_CHAIN = 'Mintlayer'
const TOKEN_PLACES = 11

const COINS = {
  Bitcoin: { name: 'Bitcoin', symbol: 'BTC', chain: 'Bitcoin', places: 8 },
  Mintlayer: {
    name: 'Mintlayer',
    symbol: 'ML',
    chain: 'Mintlayer',
    places: 11,
  },
}

const coinOf = (id) => (Object.hasOwn(COINS, id) ? COINS[id] : null)

const tokenTicker = (token) => token?.token_info?.token_ticker?.string || null

const dayChange = (price, yesterdayPrice) =>
  yesterdayPrice > 0 ? (price / yesterdayPrice - 1) * 100 : null

const describeOf = (id, token) => {
  const coin = coinOf(id)
  if (coin) return { ...coin, type: 'coin' }
  const ticker = tokenTicker(token)
  if (!ticker) return null
  const decimals = token.token_info.number_of_decimals
  return {
    name: ticker,
    symbol: ticker,
    chain: TOKEN_CHAIN,
    places: Number.isInteger(decimals) ? decimals : TOKEN_PLACES,
    type: 'token',
  }
}

const holdingDetail = ({
  id,
  amount,
  token,
  price,
  yesterdayPrice,
  isTestnet,
}) => {
  const asset = describeOf(id, token)
  if (!asset) return null
  const priced = !isTestnet && price != null
  const percent =
    priced && asset.type === 'coin' ? dayChange(price, yesterdayPrice) : null
  return {
    name: asset.name,
    symbol: asset.symbol,
    type: asset.type,
    chain: asset.chain,
    balance: formatExactDigits(amount, asset.places),
    worth: priced ? formatFiat(amount * price) : null,
    change:
      percent === null
        ? null
        : { text: formatPercent(percent), tone: toneOfChange(percent) },
    price: priced ? formatPrice(price) : UNKNOWN_FIGURE,
    network: isTestnet ? `${asset.chain} Testnet` : asset.chain,
    identity:
      asset.type === 'coin'
        ? { label: 'Asset', value: `${asset.symbol} · native` }
        : { label: 'Token ID', value: id },
  }
}

export { coinOf, holdingDetail }
