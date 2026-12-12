import { createDelegationStore } from './journalStore'

const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const intent = { poolId, amountAtoms: '100000000000', network }
const wallet = {
  accountId: 'wallet-account',
  origin: 'https://explorer.mintlayer.org',
}
const txid = 'a'.repeat(64)
const approvalId = 'b'.repeat(32)
const review = {
  type: 'review',
  mode: 'atomic_create_stake',
  txid,
  approvalId,
  feeAtoms: '50',
  delegationId:
    'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4',
}
const approval = { type: 'approve', txid, approvalId }

function fakeStorage() {
  const records = {}
  return {
    get: jest.fn(async (key) =>
      records[key] ? { [key]: JSON.parse(JSON.stringify(records[key])) } : {},
    ),
    set: jest.fn(async (values) =>
      Object.assign(records, JSON.parse(JSON.stringify(values))),
    ),
  }
}

test('competing tabs cannot overwrite a journal or acquire a second send claim', async () => {
  const store = createDelegationStore(fakeStorage())
  const [first, second] = await Promise.all([
    store.open({ intent, wallet }),
    store.open({
      intent: { ...intent, amountAtoms: '2' },
      wallet: { ...wallet, origin: 'https://second.example' },
    }),
  ])
  expect(first).toMatchObject({ created: true, record: { intent, wallet } })
  expect(second).toEqual({ key: first.key, created: false })
  await store.apply(first.key, review)
  const claims = await Promise.allSettled([
    store.apply(first.key, approval),
    store.apply(first.key, approval),
  ])
  expect(claims.map(({ status }) => status)).toEqual(['fulfilled', 'rejected'])
  expect(claims[0].value.step).toBe('sending')
})

test('an uncommitted approval does not hand the caller permission to relay', async () => {
  const storage = fakeStorage()
  const store = createDelegationStore(storage)
  const { key } = await store.open({ intent, wallet })
  await store.apply(key, review)
  storage.set.mockRejectedValueOnce(new Error('unavailable storage'))
  await expect(store.apply(key, approval)).rejects.toThrow(
    'unavailable storage',
  )
  expect((await store.recover(key)).step).toBe('needs_review')
  await expect(store.apply(key, approval)).rejects.toThrow(
    'Invalid delegation transition',
  )
})

test('a new worker can replace only a review that never acquired a send claim', async () => {
  const storage = fakeStorage()
  const first = createDelegationStore(storage)
  const { key } = await first.open({ intent, wallet })
  await first.apply(key, review)
  await expect(first.open({ intent, wallet })).resolves.toEqual({
    key,
    created: false,
  })
  const second = createDelegationStore(storage)
  await expect(second.open({ intent, wallet })).resolves.toMatchObject({
    key,
    created: true,
    record: { step: 'needs_review' },
  })
  await expect(second.apply(key, approval)).rejects.toThrow(
    'Invalid delegation transition',
  )
})

test('keeps an uncertain send guarded until the wallet proves this exact transaction confirmed', async () => {
  const storage = fakeStorage(),
    first = createDelegationStore(storage)
  const { key } = await first.open({ intent, wallet })
  await first.apply(key, review)
  await first.apply(key, approval)
  const restarted = createDelegationStore(storage)
  await expect(
    restarted.open({ intent, wallet }, { confirmedTxid: 'f'.repeat(64) }),
  ).resolves.toEqual({ key, created: false })
  await expect(restarted.inspect(key)).resolves.toMatchObject({
    step: 'unknown',
    attempt: { txid },
  })
  await expect(
    restarted.open({ intent, wallet }, { confirmedTxid: txid }),
  ).resolves.toMatchObject({
    key,
    created: true,
    record: { step: 'needs_review' },
  })
  expect(storage.set.mock.calls.at(-1)[0]).toHaveProperty([
    `mojito.walletDelegationConfirmed:${key}`,
  ])
})

test('writes the initial completed review atomically and never strands a provisional claim', async () => {
  const storage = fakeStorage(),
    store = createDelegationStore(storage)
  storage.set.mockRejectedValueOnce(new Error('temporary storage error'))
  await expect(store.open({ intent, wallet }, { review })).rejects.toThrow(
    'temporary storage error',
  )
  const reopened = await store.open({ intent, wallet }, { review })
  expect(reopened).toMatchObject({
    created: true,
    record: { step: 'review', prepared: { txid, approvalId } },
  })
})

test('abandon retries one transient cleanup failure and never releases a changed review or send claim', async () => {
  const storage = fakeStorage(),
    store = createDelegationStore(storage)
  const { key } = await store.open({ intent, wallet }, { review })
  await expect(
    store.abandon(key, { ...approval, approvalId: 'e'.repeat(32) }),
  ).resolves.toBeNull()
  storage.set.mockRejectedValueOnce(new Error('transient update failure'))
  await expect(store.abandon(key, approval)).resolves.toMatchObject({
    step: 'rejected',
  })
  await store.open({ intent, wallet }, { review })
  await store.apply(key, approval)
  await expect(store.abandon(key, approval)).resolves.toBeNull()
  await expect(store.inspect(key)).resolves.toMatchObject({
    step: 'sending',
    attempt: { txid },
  })
})

test('worker recovery persists unknown instead of accepting a replay', async () => {
  const storage = fakeStorage()
  const firstWorker = createDelegationStore(storage)
  const { key } = await firstWorker.open({ intent, wallet })
  await firstWorker.apply(key, review)
  await firstWorker.apply(key, approval)
  const resumedWorker = createDelegationStore(storage)
  await expect(resumedWorker.recover(key)).resolves.toMatchObject({
    step: 'unknown',
    attempt: { txid, approvalId },
  })
  await expect(resumedWorker.apply(key, approval)).rejects.toThrow(
    'Invalid delegation transition',
  )
  await expect(resumedWorker.open({ intent, wallet })).resolves.toEqual({
    key,
    created: false,
  })
})
