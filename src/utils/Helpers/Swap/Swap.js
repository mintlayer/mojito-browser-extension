import Decimal from 'decimal.js'

import { atomsToDecimalString } from '../ML/TransactionAmounts'
import { bech32VerifyChecksum } from '../ML/bech32'
import {
  MASK_AMOUNT,
  decimalOf,
  formatExactDigits,
} from '../Portfolio/Portfolio'
import { shorten } from '../String/String'

const COIN = 'ML'
const INPUT_PLACES = 8
const MAX_PLACES = 6
const SWAP_STEPS = 2
const ORDERS_PAGE = 20

const keyOf = (currency) =>
  currency?.type === 'Coin' ? COIN : (currency?.token_id ?? null)

const pairOf = (pay, get, coinTicker) =>
  [pay, get]
    .map((key) => (key === COIN ? coinTicker : key))
    .sort()
    .join('_')

const unlistedName = (id) => `${id.slice(6, 10)}…${id.slice(-4)}`

const nameOf = (token) => token.symbol || unlistedName(token.id)

const shortId = (id) => shorten(id, 10, 5)

const cardId = (id) => shorten(id, 9, 4)

const placesOf = (value, steps) => steps.find(([floor]) => value.gte(floor))[1]

const AMOUNT_STEPS = [
  [10000, 0],
  [100, 2],
  [1, 4],
  [0, 6],
]

const RATE_STEPS = [
  [100, 2],
  [1, 4],
  [0.01, 6],
  [0, 8],
]

const formatAmount = (value) => {
  const amount = decimalOf(value)
  return formatExactDigits(amount, placesOf(amount, AMOUNT_STEPS))
}

const formatRate = (value) => {
  const rate = decimalOf(value)
  return formatExactDigits(rate, placesOf(rate, RATE_STEPS))
}

const inputPlaces = (decimals) => Math.min(decimals, INPUT_PLACES)

const readOrder = (order) => {
  const given = decimalOf(order.initially_given.decimal)
  const gives = decimalOf(order.give_balance.decimal)
  return {
    id: order.order_id,
    rate: given.dividedBy(decimalOf(order.initially_asked.decimal)),
    left: gives.dividedBy(given).toNumber(),
    gives,
    takes: decimalOf(order.ask_balance.decimal),
    order,
  }
}

const isOpen = (view) => view.gives.gt(0) && view.takes.gt(0)

const openOrders = (orders) => orders.map(readOrder).filter(isOpen)

const ordersOfPair = (views, pay, get) =>
  views.filter(
    ({ order }) =>
      keyOf(order.ask_currency) === pay && keyOf(order.give_currency) === get,
  )

const fits = (view, amount) => amount.isZero() || amount.lte(view.takes)

const chooseOrder = (views, amount, pickedId) => {
  const fitting = views.filter((view) => fits(view, amount))
  const best = fitting.reduce(
    (top, view) => (top && top.rate.gte(view.rate) ? top : view),
    null,
  )
  const picked = fitting.find((view) => view.id === pickedId)
  return { best, chosen: picked ?? best }
}

const sortOrders = (views, amount, by) => {
  const measure = by === 'size' ? (view) => view.gives : (view) => view.rate
  return [...views].sort((a, b) => {
    const fitA = fits(a, amount)
    if (fitA !== fits(b, amount)) return fitA ? -1 : 1
    return measure(b).comparedTo(measure(a))
  })
}

const largestTake = (views) =>
  views.reduce((top, view) => Decimal.max(top, view.takes), new Decimal(0))

const receiveOf = (amount, view, payDecimals, getDecimals) => {
  const fill = BigInt(
    decimalOf(amount)
      .times(new Decimal(10).pow(payDecimals))
      .toFixed(0, Decimal.ROUND_DOWN),
  )
  const atoms =
    (fill * BigInt(view.order.initially_given.atoms)) /
    BigInt(view.order.initially_asked.atoms)
  return new Decimal(atomsToDecimalString(atoms, getDecimals))
}

const smallestFill = (view, payDecimals) => {
  const asked = BigInt(view.order.initially_asked.atoms)
  const given = BigInt(view.order.initially_given.atoms)
  return atomsToDecimalString((asked + given - 1n) / given, payDecimals)
}

const maxAmount = ({ balance, fee, payIsCoin, views, decimals }) => {
  const spendable = decimalOf(balance).minus(payIsCoin ? fee : 0)
  const capped = views.length
    ? Decimal.min(spendable, largestTake(views))
    : spendable
  return Decimal.max(capped, 0)
    .toDecimalPlaces(Math.min(decimals, MAX_PLACES), Decimal.ROUND_DOWN)
    .toFixed()
}

const swapError = ({
  amount,
  balance,
  hidden,
  symbol,
  views,
  receive,
  least,
  payIsCoin,
  fee,
}) => {
  if (amount.isZero()) return ''
  if (amount.gt(balance)) {
    return `Not enough ${symbol} — you have ${
      hidden ? MASK_AMOUNT : formatAmount(balance)
    }`
  }
  if (views.length > 0 && !views.some((view) => fits(view, amount))) {
    return `No single order takes ${formatAmount(amount)} ${symbol}. Largest takes ${formatAmount(largestTake(views))} ${symbol}.`
  }
  if (least && receive.isZero()) {
    return `Too small for this order — pay at least ${least} ${symbol}`
  }
  if (payIsCoin && fee !== null && amount.plus(fee).gt(balance)) {
    return `Leave ${formatAmount(fee)} ${symbol} for the network fee`
  }
  return ''
}

const ordersCaption = ({ views, amount, pay, get }) => {
  if (views.length === 0) return `None for ${pay} → ${get}`
  if (amount.isZero()) return `${views.length} open · ${get} for ${pay}`
  const fitting = views.filter((view) => fits(view, amount)).length
  return `${fitting} of ${views.length} can fill ${formatAmount(amount)} ${pay}`
}

const rateLine = ({ chosen, views, pay, get }) => {
  if (chosen) return `1 ${pay} = ${formatRate(chosen.rate)} ${get}`
  return views.length > 0 ? '—' : ''
}

const rateNote = ({ chosen, best }) => {
  if (!chosen) return ''
  return chosen === best ? 'Best rate' : 'Selected order'
}

const percentLeft = (view) => Math.round(view.left * 100)

const tooSmallNote = (view, amount, pay) =>
  `Too small for ${formatAmount(amount)} ${pay} · max ${formatAmount(view.takes)}`

const tooSmallToast = (amount, pay) =>
  `This order is too small for ${formatAmount(amount)} ${pay}`

const matchesQuery = (token, query) => {
  const wanted = query.trim().toLowerCase()
  if (token.key === COIN) {
    return `${token.symbol} mintlayer coin`.toLowerCase().includes(wanted)
  }
  return (
    Boolean(token.symbol?.toLowerCase().includes(wanted)) ||
    token.id.toLowerCase().includes(wanted)
  )
}

const tokenSections = (tokens, query) => {
  const found = tokens.filter((token) => matchesQuery(token, query))
  return [
    {
      title: 'In your wallet',
      tokens: found.filter((token) => token.balance > 0),
    },
    {
      title: 'Mintlayer tokens',
      tokens: found.filter((token) => !(token.balance > 0)),
    },
  ].filter((section) => section.tokens.length > 0)
}

const tokenCaption = (token) =>
  token.key === COIN
    ? `Coin · ${token.decimals} decimals`
    : `${shortId(token.id)} · ${token.decimals} dec`

const tokenIdHrp = (isTestnet) => (isTestnet ? 'tmltk' : 'mmltk')

const tokenIdPrefix = (isTestnet) => `${tokenIdHrp(isTestnet)}1`

const looksLikeTokenId = (query, isTestnet) => {
  const id = query.trim()
  const hrp = tokenIdHrp(isTestnet)
  return (
    new RegExp(`^${hrp}1[a-z0-9]{30,}$`).test(id) &&
    bech32VerifyChecksum(id, [hrp])
  )
}

const noTokensNote = (query, isTestnet) =>
  query.trim().startsWith(tokenIdPrefix(isTestnet))
    ? 'This token ID is not on Mintlayer or has no orders.'
    : `Search by symbol or paste a full token ID (${tokenIdPrefix(isTestnet)}…).`

export {
  COIN,
  SWAP_STEPS,
  ORDERS_PAGE,
  keyOf,
  pairOf,
  unlistedName,
  nameOf,
  shortId,
  cardId,
  formatAmount,
  formatRate,
  inputPlaces,
  readOrder,
  openOrders,
  ordersOfPair,
  fits,
  chooseOrder,
  sortOrders,
  largestTake,
  receiveOf,
  smallestFill,
  maxAmount,
  swapError,
  ordersCaption,
  rateLine,
  rateNote,
  percentLeft,
  tooSmallNote,
  tooSmallToast,
  matchesQuery,
  tokenSections,
  tokenCaption,
  looksLikeTokenId,
  noTokensNote,
}
