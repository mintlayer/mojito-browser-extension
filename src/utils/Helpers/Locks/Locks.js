import { formatRoughWait } from '../Portfolio/Portfolio'

const BLOCK_TIME_SECONDS = 120

const blockCountLock = (utxo, transactions, currentHeight) => {
  const initialTransaction = transactions.find(
    (tx) => tx.txid === utxo.outpoint.source_id,
  )

  if (!initialTransaction) return null

  const blocksToUnlock =
    utxo.utxo.lock.content - initialTransaction.confirmations

  if (blocksToUnlock < 0) return null

  const unlockHeight =
    currentHeight - initialTransaction.confirmations + utxo.utxo.lock.content
  const timestamp =
    parseInt(initialTransaction.date) +
    utxo.utxo.lock.content * BLOCK_TIME_SECONDS
  const progress = initialTransaction.confirmations / utxo.utxo.lock.content

  return {
    ...utxo,
    computed: {
      blocksToUnlock,
      unlockHeight,
      timestamp,
      progress: Math.min(progress, 1),
    },
  }
}

const lockOf = (utxo, transactions, currentHeight) => {
  if (utxo.utxo.lock.type === 'ForBlockCount') {
    return blockCountLock(utxo, transactions, currentHeight)
  }
  if (utxo.utxo.lock.type === 'UntilTime') {
    return {
      ...utxo,
      computed: { timestamp: Number(utxo.utxo.lock.content.timestamp) },
    }
  }
  return null
}

const activeLocks = (lockedUtxos, transactions, currentHeight) =>
  lockedUtxos
    .map((utxo) => lockOf(utxo, transactions, currentHeight))
    .filter(Boolean)
    .sort((a, b) => a.computed.timestamp - b.computed.timestamp)

const lockSummary = (locks, nowSeconds) =>
  locks.length === 0
    ? null
    : {
        count: locks.length,
        next: formatRoughWait((locks[0].computed.timestamp - nowSeconds) / 60),
      }

export { BLOCK_TIME_SECONDS, activeLocks, lockSummary }
