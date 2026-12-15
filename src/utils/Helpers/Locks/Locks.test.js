import { BLOCK_TIME_SECONDS, activeLocks, lockSummary } from './Locks'

const utxo = (source, lock, amount = '1') => ({
  outpoint: { source_id: source, index: 0 },
  utxo: { lock, value: { amount: { decimal: amount } } },
})

const transactions = [
  { txid: 'a', confirmations: 10, date: '1000' },
  { txid: 'b', confirmations: 50, date: '2000' },
  { txid: 'c', confirmations: 100, date: '3000' },
]

test('works out when a block-count lock opens and how far it has come', () => {
  const [lock] = activeLocks(
    [utxo('a', { type: 'ForBlockCount', content: 40 })],
    transactions,
    500,
  )

  expect(lock.computed).toEqual({
    blocksToUnlock: 30,
    unlockHeight: 530,
    timestamp: 1000 + 40 * BLOCK_TIME_SECONDS,
    progress: 0.25,
  })
  expect(lock.outpoint.source_id).toBe('a')
})

test('keeps a lock that opens with this block and caps its progress', () => {
  const [lock] = activeLocks(
    [utxo('b', { type: 'ForBlockCount', content: 50 })],
    transactions,
    800,
  )

  expect(lock.computed.blocksToUnlock).toBe(0)
  expect(lock.computed.progress).toBe(1)
})

test('drops locks that are open, unknown or of another kind', () => {
  expect(
    activeLocks(
      [
        utxo('c', { type: 'ForBlockCount', content: 40 }),
        utxo('zz', { type: 'ForBlockCount', content: 40 }),
        utxo('a', { type: 'ForEver', content: 1 }),
      ],
      transactions,
      500,
    ),
  ).toEqual([])
})

test('takes a time lock at its word and orders locks by when they open', () => {
  const locks = activeLocks(
    [
      utxo('a', { type: 'UntilTime', content: { timestamp: '9000' } }),
      utxo('a', { type: 'ForBlockCount', content: 40 }),
      utxo('b', { type: 'UntilTime', content: { timestamp: '5000' } }),
    ],
    transactions,
    500,
  )

  expect(locks.map((lock) => lock.computed.timestamp)).toEqual([
    5000,
    1000 + 40 * BLOCK_TIME_SECONDS,
    9000,
  ])
  expect(locks[0].computed).toEqual({ timestamp: 5000 })
})

test('sums up the locks: how many, and how soon the first opens', () => {
  const locks = [
    { computed: { timestamp: 4600 } },
    { computed: { timestamp: 90000 } },
  ]

  expect(lockSummary(locks, 1000)).toEqual({ count: 2, next: '~1 h' })
  expect(lockSummary(locks.slice(0, 1), 4000)).toEqual({
    count: 1,
    next: '~10 min',
  })
  expect(lockSummary([], 1000)).toBeNull()
})
