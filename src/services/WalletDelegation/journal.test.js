import {
  advanceDelegation,
  createDelegationJournal,
  delegationJournalKey,
  delegationReceipt,
  recoverDelegation,
} from './journal'

const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const delegationId =
  'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4'
const anotherDelegation =
  'tdelg1pqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqp9gmdw'
const intent = { poolId, amountAtoms: '100000000000', network }
const wallet = {
  accountId: 'wallet-account',
  origin: 'https://explorer.mintlayer.org',
}
const txid = 'a'.repeat(64)
const approvalId = 'b'.repeat(32)
const start = (existingDelegationId) =>
  createDelegationJournal({ intent, wallet, existingDelegationId })
const event = (record, type, fields = {}) =>
  advanceDelegation(record, { type, ...fields })
const reference = { approvalId, txid }
const prepared = (record) =>
  event(record, 'review', {
    ...reference,
    mode: record.mode,
    delegationId,
    feeAtoms: '50',
  })
const approve = (record) => event(record, 'approve', reference)

// These are trusted wallet events; nothing in this test advertises a capability.
test('shares the journal key across origins and amounts for one account, chain and pool', () => {
  expect(delegationJournalKey(start())).toBe(
    delegationJournalKey(
      createDelegationJournal({
        intent: { ...intent, amountAtoms: '1' },
        wallet: { ...wallet, origin: 'https://second.example' },
      }),
    ),
  )
  expect(delegationJournalKey(start())).not.toBe(
    delegationJournalKey(
      createDelegationJournal({
        intent,
        wallet: { ...wallet, accountId: 'different-account' },
      }),
    ),
  )
})

test.each([
  ['first delegation', undefined, 'atomic_create_stake'],
  ['existing delegation', delegationId, 'stake_existing'],
])(
  '%s produces one review, one send claim and one stake receipt',
  (_name, existingId, mode) => {
    const state = start(existingId)
    expect(state).toMatchObject({ step: 'needs_review', mode })
    const ready = prepared(state)
    expect(delegationReceipt(ready)).toBeNull()
    const sending = approve(ready)
    expect(sending).toMatchObject({
      step: 'sending',
      attempt: { ...reference, delegationId },
    })
    expect(() => approve(sending)).toThrow('Invalid delegation transition')
    expect(delegationReceipt(sending)).toEqual({
      status: 'unknown',
      phase: 'stake',
      network,
      txid,
      next: 'wallet',
    })
    const receipt = delegationReceipt(event(sending, 'accepted', reference))
    expect(receipt).toEqual({
      status: 'submitted',
      phase: 'stake',
      network,
      txid,
    })
  },
)

test('never permits separate creation or approval of a different delegation, review or transaction', () => {
  const state = start()
  expect(() =>
    event(state, 'review', {
      ...reference,
      mode: 'create_only',
      delegationId,
      feeAtoms: '50',
    }),
  ).toThrow('Invalid delegation transition')
  expect(() =>
    event(start(delegationId), 'review', {
      ...reference,
      mode: 'stake_existing',
      delegationId: anotherDelegation,
      feeAtoms: '50',
    }),
  ).toThrow('Invalid delegation transition')
  const ready = prepared(state)
  expect(() =>
    event(ready, 'approve', { ...reference, txid: 'c'.repeat(64) }),
  ).toThrow('Invalid delegation transition')
  expect(() =>
    event(ready, 'approve', { ...reference, approvalId: 'd'.repeat(32) }),
  ).toThrow('Invalid delegation transition')
})

test('rejects exact stale approval even after preparing the same txid again on recovery', () => {
  const recovered = recoverDelegation(prepared(start()))
  const renewed = event(recovered, 'review', {
    ...reference,
    approvalId: 'e'.repeat(32),
    mode: recovered.mode,
    delegationId,
    feeAtoms: '50',
  })
  expect(() => approve(renewed)).toThrow('Invalid delegation transition')
})

test('before sending, rejection is definitive and the rejected approval cannot be replayed', () => {
  const rejected = event(prepared(start()), 'reject')
  expect(delegationReceipt(rejected)).toEqual({
    status: 'rejected',
    phase: null,
    code: 'USER_REJECTED',
  })
  expect(() => approve(rejected)).toThrow('Invalid delegation transition')
})

test('uncertainty, a worker restart, or a closing approval window cannot enable another send', () => {
  const sending = approve(prepared(start()))
  for (const unknown of [
    event(sending, 'uncertain', reference),
    recoverDelegation(sending),
    event(sending, 'reject'),
  ]) {
    expect(delegationReceipt(unknown)).toEqual({
      status: 'unknown',
      phase: 'stake',
      network,
      txid,
      next: 'wallet',
    })
    expect(() => approve(unknown)).toThrow('Invalid delegation transition')
    expect(() => event(unknown, 'accepted', reference)).toThrow(
      'Invalid delegation transition',
    )
  }
  expect(() =>
    event(sending, 'accepted', { ...reference, txid: '4'.repeat(64) }),
  ).toThrow('Invalid delegation transition')
  expect(() =>
    event(sending, 'accepted', { ...reference, approvalId: 'f'.repeat(32) }),
  ).toThrow('Invalid delegation transition')
})
