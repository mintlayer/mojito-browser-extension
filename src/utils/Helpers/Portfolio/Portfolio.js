// How the Mojito Mobile Wallet v2 design prints figures on the wallet
// screen (mobile src/wallet/portfolio/format.ts), for plain JS numbers.

const CURRENCY_SIGN = '$'

const EXACT_PLACES = 12

const UNKNOWN_FIGURE = '—'
const MASK_AMOUNT = '••••••'
const MASK_WORTH = '•••'

const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

const toHundredths = (value) => Number(Number(value || 0).toFixed(2)) || 0

const splitFiat = (value) => {
  const [units, cents] = toHundredths(value).toFixed(2).split('.')
  return { whole: CURRENCY_SIGN + group(units), fraction: '.' + cents }
}

const formatFiat = (value) => {
  const { whole, fraction } = splitFiat(value)
  return whole + fraction
}

const formatPercent = (percent) => {
  const rounded = toHundredths(percent)
  return `${rounded < 0 ? '-' : '+'}${Math.abs(rounded).toFixed(2)}%`
}

const formatChange = (percent, value) =>
  `${formatPercent(percent)} · ${formatFiat(value)}`

const cutFixed = (value, places) => {
  const [units, rest] = value.toFixed(Math.max(places, EXACT_PLACES)).split('.')
  return places === 0 ? units : `${units}.${rest.slice(0, places)}`
}

const smallestShown = (places) =>
  places === 0 ? '1' : `0.${'1'.padStart(places, '0')}`

const formatQuantity = (quantity, places, symbol) => {
  const value = Number(quantity || 0)
  const cut = cutFixed(value, places)
  if (value > 0 && Number(cut) === 0) {
    return `<${smallestShown(places)} ${symbol}`
  }
  const [units, rest] = cut.split('.')
  return `${group(units)}${rest === undefined ? '' : '.' + rest} ${symbol}`
}

const formatWorth = (value) =>
  value === null || value === undefined || Number.isNaN(value)
    ? UNKNOWN_FIGURE
    : formatFiat(value)

const toneOfChange = (percent) => {
  const rounded = toHundredths(percent)
  if (rounded > 0) return 'up'
  if (rounded < 0) return 'down'
  return 'flat'
}

const holdingName = (name, isTestnet) =>
  isTestnet ? `${name} (Testnet)` : name

export {
  UNKNOWN_FIGURE,
  MASK_AMOUNT,
  MASK_WORTH,
  splitFiat,
  formatFiat,
  formatPercent,
  formatChange,
  formatQuantity,
  formatWorth,
  toneOfChange,
  holdingName,
}
