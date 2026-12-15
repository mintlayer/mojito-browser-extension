import {
  UNKNOWN_FIGURE,
  formatCount,
  formatExactDigits,
  formatFiat,
  formatFullDate,
} from '../Portfolio/Portfolio'
import {
  counterpartyLabel,
  directionOf,
  kindName,
  kindOf,
} from '../TransactionKind/TransactionKind'

const COIN_SYMBOLS = { Bitcoin: 'BTC', Mintlayer: 'ML' }
const COIN_PLACES = { Bitcoin: 8, Mintlayer: 11 }
const SWAP_PLACES = 11

const NOTES = {
  confirmed: 'This transaction is final and recorded on-chain.',
  Bitcoin:
    'Waiting for the first block confirmation. This usually takes about ten minutes.',
  Mintlayer:
    'Waiting for the first block confirmation. This usually takes about two minutes.',
}

const signed = (amount, incoming, places, symbol) => {
  const value = Number(amount) || 0
  const sign = value === 0 ? '' : incoming ? '+' : '-'
  return `${sign}${formatExactDigits(value, places)} ${symbol}`
}

const swapOf = (value) => (value?.from && value.to ? value : null)

const movedOf = (tx, kind, symbol, coin) => {
  if (kind === 'self') return symbol === coin ? Number(tx.fee) || 0 : 0
  return Number(tx.value) || 0
}

const confirmationsOf = (tx, chain, tipHeight) => {
  if (chain !== 'Bitcoin') return tx.confirmations ?? null
  return tx.blockHeight && tipHeight ? tipHeight - tx.blockHeight + 1 : null
}

const transactionDetail = ({
  tx,
  chain,
  symbol,
  places,
  price,
  isTestnet,
  tipHeight,
  tickerOf,
}) => {
  const kind = kindOf(tx)
  const incoming = directionOf(kind) === 'in'
  const confirmed = Boolean(tx.isConfirmed ?? tx.date)
  const coin = COIN_SYMBOLS[chain]
  const swap = swapOf(tx.value)
  const moved = swap ? 0 : movedOf(tx, kind, symbol, coin)
  const counterparty = tx.counterparty ?? tx.destAddress ?? null
  const paid = tx.direction === 'out' || kind === 'withdrawn'
  const confirmations = confirmationsOf(tx, chain, tipHeight)

  return {
    txid: tx.txid,
    title: kindName(kind),
    status: confirmed ? 'confirmed' : 'pending',
    amount: swap
      ? signed(swap.from.amount, false, SWAP_PLACES, tickerOf(swap.from))
      : signed(moved, incoming, places, symbol),
    swappedFor: swap
      ? signed(swap.to.amount, true, SWAP_PLACES, tickerOf(swap.to))
      : null,
    fiat:
      !isTestnet && price != null && symbol === coin && moved !== 0
        ? `≈ ${formatFiat(Math.abs(moved) * price)}`
        : null,
    counterparty: counterparty
      ? { label: counterpartyLabel(kind), value: counterparty }
      : null,
    network: isTestnet ? `${chain} Testnet` : chain,
    fee:
      paid && Number(tx.fee) > 0
        ? `${formatExactDigits(tx.fee, COIN_PLACES[chain])} ${coin}`
        : null,
    date: tx.date
      ? formatFullDate(tx.date * 1000)
      : tx.at
        ? formatFullDate(tx.at)
        : UNKNOWN_FIGURE,
    confirmations: !confirmed
      ? '0 of 1'
      : confirmations != null
        ? formatCount(confirmations)
        : UNKNOWN_FIGURE,
    note: confirmed ? NOTES.confirmed : NOTES[chain],
  }
}

export { transactionDetail }
