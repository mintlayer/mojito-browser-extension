// How the Mojito Mobile Wallet v2 design prints figures on the wallet
// screen (mobile src/wallet/portfolio/format.ts), for plain JS numbers.

import Decimal from 'decimal.js'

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

const decimalOf = (quantity) => {
  try {
    return new Decimal(quantity || 0)
  } catch {
    return new Decimal(0)
  }
}

const formatExactDigits = (quantity, places) => {
  const [units, fraction] = decimalOf(quantity)
    .toDecimalPlaces(places, Decimal.ROUND_DOWN)
    .toFixed()
    .split('.')
  return `${group(units)}${fraction ? '.' + fraction : ''}`
}

const formatPrice = (value) => {
  if (value <= 0) return formatFiat(value)
  const places = Math.max(2, 3 - Math.floor(Math.log10(value)))
  const rounded = value.toFixed(places)
  if (Number(rounded) >= 1) return formatFiat(Number(rounded))
  return CURRENCY_SIGN + rounded.replace(/(\.\d\d\d*?)0+$/, '$1')
}

const formatRoughWait = (minutes) => {
  if (minutes < 60) return `~${Math.max(1, Math.round(minutes))} min`
  if (minutes < 48 * 60) return `~${Math.round(minutes / 60)} h`
  return `~${Math.round(minutes / (24 * 60))} days`
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const pad = (value) => String(value).padStart(2, '0')

const formatFullDate = (at) => {
  const when = new Date(at)
  return `${when.getDate()} ${MONTHS[when.getMonth()]} ${when.getFullYear()}, ${pad(when.getHours())}:${pad(when.getMinutes())}`
}

const formatCount = (count) => group(String(count))

const formatDay = (at) => {
  const when = new Date(at)
  return `${when.getDate()} ${MONTHS[when.getMonth()]}`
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

const ALLOCATION_SLOTS = 4

const formatShare = (share) =>
  share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`

const allocationOf = (assets) => {
  const valued = assets
    .map(({ id, symbol, amount, price }) => ({
      id,
      label: symbol,
      value: (amount || 0) * (price || 0),
    }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value)
  const total = valued.reduce((sum, { value }) => sum + value, 0)
  const slices =
    valued.length > ALLOCATION_SLOTS
      ? [
          ...valued.slice(0, ALLOCATION_SLOTS - 1),
          {
            id: 'other',
            label: 'Other',
            value: valued
              .slice(ALLOCATION_SLOTS - 1)
              .reduce((sum, { value }) => sum + value, 0),
          },
        ]
      : valued
  return slices.map(({ id, label, value }) => ({
    id,
    label,
    share: value / total,
    percent: formatShare(value / total),
  }))
}

export {
  UNKNOWN_FIGURE,
  MASK_AMOUNT,
  MASK_WORTH,
  decimalOf,
  splitFiat,
  formatFiat,
  formatPercent,
  formatChange,
  formatQuantity,
  formatExactDigits,
  formatPrice,
  formatRoughWait,
  formatFullDate,
  formatCount,
  formatDay,
  formatWorth,
  toneOfChange,
  holdingName,
  allocationOf,
}
