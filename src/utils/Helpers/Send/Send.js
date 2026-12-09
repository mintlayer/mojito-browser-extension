import Decimal from 'decimal.js'

import {
  atomsToDecimalString,
  findRelevantOutputs,
  resolveAssetDecimals,
  signerOutputDestination,
} from '../ML/TransactionAmounts'
import { decimalOf, formatDay, formatFiat } from '../Portfolio/Portfolio'
import { shorten } from '../String/String'
import { kindOf } from '../TransactionKind/TransactionKind'

const SEND_STEPS = 3
const SMALLEST_ML = 0.00000000001
const RECENT_RECIPIENTS = 5
const SHORT_HEAD = 7
const SHORT_TAIL = 4

const shortenAddress = (address) => shorten(address, SHORT_HEAD, SHORT_TAIL)

const checkRecipient = (address, isValid, chain) => {
  const trimmed = address.trim()
  if (trimmed === '') return { valid: false, message: null }
  return isValid(trimmed)
    ? { valid: true, message: null }
    : { valid: false, message: `This doesn't look like a ${chain} address` }
}

const cleanAmount = (text, decimals) => {
  const [whole, ...rest] = text
    .replace(/,/g, '.')
    .replace(/[^\d.]/g, '')
    .split('.')
  const units = whole.replace(/^0+(?=\d)/, '')
  if (rest.length === 0 || decimals === 0) return units
  return `${units || '0'}.${rest.join('').slice(0, decimals)}`
}

const tokenAmount = (entered, unit, price) => {
  const value = decimalOf(entered)
  if (unit === 'fiat')
    return price > 0 ? value.dividedBy(price) : new Decimal(0)
  return value
}

const checkAmount = ({
  amount,
  balance,
  fee,
  feeBalance,
  symbol,
  feeSymbol,
  feeFromBalance,
}) => {
  const value = decimalOf(amount)
  if (value.lte(0)) return { valid: false, message: null }
  const held = decimalOf(balance)
  const cost = decimalOf(fee)
  if (feeFromBalance) {
    return value.plus(cost).gt(held)
      ? { valid: false, message: `Not enough ${symbol} for amount + fee` }
      : { valid: true, message: null }
  }
  if (value.gt(held)) {
    return { valid: false, message: `Not enough ${symbol} for this payment` }
  }
  if (cost.gt(decimalOf(feeBalance))) {
    return {
      valid: false,
      message: `Not enough ${feeSymbol} to pay the network fee`,
    }
  }
  return { valid: true, message: null }
}

const maxAmount = ({ balance, fee, decimals, feeIncluded }) => {
  const most = feeIncluded
    ? decimalOf(balance).minus(decimalOf(fee))
    : decimalOf(balance)
  return most.gt(0)
    ? most.toDecimalPlaces(decimals, Decimal.ROUND_DOWN).toFixed()
    : '0'
}

const fiatEquivalent = (amount, price) =>
  price > 0
    ? `≈ ${formatFiat(decimalOf(amount).times(price).toNumber())}`
    : null

const recentRecipients = (
  transactions,
  symbolOf,
  limit = RECENT_RECIPIENTS,
) => {
  const seen = new Set()
  return transactions
    .filter((tx) => {
      const address = tx.counterparty
      if (kindOf(tx) !== 'sent' || !address || seen.has(address)) return false
      seen.add(address)
      return true
    })
    .slice(0, limit)
    .map((tx) => ({
      address: tx.counterparty,
      name: `Sent ${decimalOf(tx.value).toFixed()} ${symbolOf(tx)}${
        tx.date ? ` · ${formatDay(tx.date * 1000)}` : ''
      }`,
    }))
}

const MIN_RELAY_RATE = 1
const RATE_LEVELS = ['LOW', 'MEDIUM', 'HIGH']

const feeRatesOf = (parsed, isTestnet) => {
  const rates = Object.fromEntries(
    RATE_LEVELS.map((level) => [
      level,
      Number(parsed?.[level]) > 0 ? Math.ceil(parsed[level]) : null,
    ]),
  )
  if (RATE_LEVELS.every((level) => rates[level] !== null)) return rates
  if (!isTestnet) return null
  return Object.fromEntries(
    RATE_LEVELS.map((level) => [level, rates[level] ?? MIN_RELAY_RATE]),
  )
}

const coinUtxosOf = (utxos) =>
  utxos.filter((item) => item.utxo?.value?.type === 'Coin')

const feeText = ({ loading, fee, symbol, suffix = '' }) => {
  if (loading) return 'calculating…'
  return fee !== null ? `≈ ${fee} ${symbol}${suffix}` : '—'
}

const sentMessage = (amount, symbol, address) =>
  `${amount} ${symbol} is on its way to ${shortenAddress(address)}.`

const sentOf = (transaction, ownAddresses, tokenDecimalsById) => {
  const outputs = transaction?.outputs
  if (!Array.isArray(outputs)) return null
  const { outputs: paid, toSelf } = findRelevantOutputs(outputs, ownAddresses)
  const address = signerOutputDestination(paid[0])
  if (toSelf || paid.length !== 1 || !address) return null
  try {
    const {
      token_id: tokenId = null,
      amount: { atoms },
    } = paid[0].value
    const amount = atomsToDecimalString(
      BigInt(atoms),
      resolveAssetDecimals(tokenId, tokenDecimalsById),
    )
    return { amount, tokenId, address }
  } catch {
    return null
  }
}

export {
  SEND_STEPS,
  SMALLEST_ML,
  checkAmount,
  checkRecipient,
  cleanAmount,
  coinUtxosOf,
  feeRatesOf,
  feeText,
  fiatEquivalent,
  maxAmount,
  recentRecipients,
  sentMessage,
  sentOf,
  shortenAddress,
  tokenAmount,
}
