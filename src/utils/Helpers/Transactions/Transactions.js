import * as Format from '../Number/Format'
import { kindOf } from '../TransactionKind/TransactionKind'

const COINS = ['BTC', 'ML']

const amountOf = (tx, kind, sym) => {
  if (kind === 'self') return COINS.includes(sym) ? Number(tx.fee) || 0 : 0
  if (tx.value == null || typeof tx.value === 'object') return null
  return sym === 'BTC' ? Format.BTCValue(tx.value) : tx.value
}

const dateOf = (at) =>
  new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

const whenOf = (tx) => {
  if (tx.date) return dateOf(tx.date * 1000)
  return tx.at ? `Awaiting confirmation · ${dateOf(tx.at)}` : 'Pending'
}

const adaptDesignTx = (tx, sym, chain) => {
  const kind = kindOf(tx)
  return {
    kind,
    sym,
    chain,
    amount: amountOf(tx, kind, sym),
    when: whenOf(tx),
    status: tx.date ? 'Confirmed' : 'Pending',
    hash: tx.txid,
  }
}

const NOT_IN_A_BLOCK = Number.MAX_SAFE_INTEGER

const activitySeq = (tx) => tx.date || (tx.at ? tx.at / 1000 : NOT_IN_A_BLOCK)

const transactionPath = (t) =>
  t.hash ? `/transaction/${t.chain}/${encodeURIComponent(t.hash)}` : null

// Resolves the ticker shown next to a Mintlayer transaction's amount:
// coin txs -> ML, token txs -> the token's ticker from the balances or the
// whole-network token map, with a neutral fallback.
const resolveTxSymbol = (tx, tokenBalances = {}, tokenMap = {}) => {
  const tokenId = tx?.token_id
  if (!tokenId) return 'ML'

  const info = tokenBalances[tokenId]?.token_info?.token_ticker
  const ticker =
    (typeof info === 'object' ? info?.string : info) || tokenMap[tokenId]
  return ticker || 'Token'
}

const activityOf = ({ btc, ml, tokenBalances, tokenMap }) =>
  [
    ...(btc || []).map((tx) => [
      activitySeq(tx),
      adaptDesignTx(tx, 'BTC', 'Bitcoin'),
    ]),
    ...(ml || []).map((tx) => [
      activitySeq(tx),
      adaptDesignTx(
        tx,
        resolveTxSymbol(tx, tokenBalances, tokenMap),
        'Mintlayer',
      ),
    ]),
  ]
    .sort(([a], [b]) => b - a)
    .map(([, row]) => row)

export {
  activityOf,
  activitySeq,
  adaptDesignTx,
  resolveTxSymbol,
  transactionPath,
}
