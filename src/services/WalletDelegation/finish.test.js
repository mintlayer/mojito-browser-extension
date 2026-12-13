import { finishDelegationApproval } from './finish'
import { createDelegationStore } from './journalStore'

const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const intent = {
  network,
  poolId: 'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u',
  amountAtoms: '1200',
}
const wallet = {
  accountId: 'fixture',
  origin: 'https://babbage.explorer.mintlayer.org',
}
const delegationId =
  'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4'
const txid = 'a'.repeat(64),
  approvalId = 'b'.repeat(32),
  signedHex = 'feed'
const reference = { txid, approvalId }

async function prepared() {
  const records = new Map()
  const clone = (record) => JSON.parse(JSON.stringify(record))
  const storage = {
    get: jest.fn(async (key) =>
      records.has(key) ? { [key]: clone(records.get(key)) } : {},
    ),
    set: jest.fn(async (values) =>
      Object.entries(values).forEach(([key, record]) =>
        records.set(key, clone(record)),
      ),
    ),
  }
  const store = createDelegationStore(storage)
  const { key } = await store.open({ intent, wallet })
  const review = {
    ...reference,
    intent,
    wallet,
    delegationId,
    mode: 'atomic_create_stake',
    feeAtoms: '15',
  }
  await store.apply(key, { type: 'review', ...review })
  const sign = jest.fn(() => ({ txid, network, signedHex }))
  const request = jest.fn(async () => ({
    ok: true,
    json: async () => ({ tx_id: txid }),
  }))
  const verifyBinding = jest.fn(async () => null)
  const context = {
    store,
    key,
    preparation: { review, sign },
    verifyBinding,
    canDispatch: () => true,
    enabled: { testnet: true },
    request,
  }
  return { context, sign, request, verifyBinding, storage, key }
}

const unavailable = (code) => ({ status: 'unavailable', phase: null, code })
const unknown = {
  status: 'unknown',
  phase: 'stake',
  network,
  txid,
  next: 'wallet',
}

test('only one persisted claim can authorize signing and one pinned relay', async () => {
  const { context, sign, request, verifyBinding } = await prepared()
  const replies = await Promise.all([
    finishDelegationApproval(context, reference, {}),
    finishDelegationApproval(context, reference, {}),
  ])
  expect(replies).toContainEqual({
    status: 'submitted',
    phase: 'stake',
    network,
    txid,
  })
  expect(replies).toContainEqual(unavailable('DELEGATION_BUSY'))
  expect(sign).toHaveBeenCalledTimes(1)
  expect(sign.mock.calls[0][0]).toMatchObject({
    step: 'sending',
    attempt: reference,
  })
  expect(request).toHaveBeenCalledTimes(1)
  expect(request).toHaveBeenCalledWith(
    'https://mojito-api.mintlayer.org/mintlayer/testnet/transaction',
    expect.objectContaining({
      method: 'POST',
      body: signedHex,
      redirect: 'error',
    }),
  )
  expect(verifyBinding).toHaveBeenCalledTimes(4)
})

test('wrong approval, disabled chain, and missing live binding never sign or relay', async () => {
  const { context, sign, request, verifyBinding } = await prepared()
  await expect(
    finishDelegationApproval(
      context,
      { ...reference, approvalId: 'c'.repeat(32) },
      {},
    ),
  ).resolves.toEqual(unavailable('SESSION_MISMATCH'))
  await expect(
    finishDelegationApproval(
      { ...context, enabled: { mainnet: true } },
      reference,
      {},
    ),
  ).resolves.toEqual(unavailable('DELEGATION_UNSUPPORTED'))
  verifyBinding.mockResolvedValueOnce('WALLET_LOCKED')
  await expect(
    finishDelegationApproval(context, reference, {}),
  ).resolves.toEqual(unavailable('WALLET_LOCKED'))
  expect(sign).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
})

test('revoking authorization after claim but before relay prevents the POST', async () => {
  const { context, key, request, verifyBinding } = await prepared()
  verifyBinding
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce('SESSION_MISMATCH')
  expect(await finishDelegationApproval(context, reference, {})).toEqual(
    unavailable('SESSION_MISMATCH'),
  )
  expect(request).not.toHaveBeenCalled()
  await expect(context.store.inspect(key)).resolves.toMatchObject({
    step: 'not_dispatched',
  })
  await expect(context.store.open({ intent, wallet })).resolves.toMatchObject({
    created: true,
  })
})

test('synchronous fence catches invalidation during the last awaited liveness check', async () => {
  const { context, request, verifyBinding, key } = await prepared()
  let valid = true
  verifyBinding
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(null)
    .mockImplementationOnce(async () => {
      valid = false
      return null
    })
  const result = await finishDelegationApproval(
    { ...context, canDispatch: () => valid },
    reference,
    {},
  )
  expect(result).toEqual(unavailable('SESSION_MISMATCH'))
  expect(request).not.toHaveBeenCalled()
  await expect(context.store.inspect(key)).resolves.toMatchObject({
    step: 'not_dispatched',
  })
})

test('missing dispatch predicate is fail-closed', async () => {
  const { context, request } = await prepared()
  await expect(
    finishDelegationApproval(
      { ...context, canDispatch: undefined },
      reference,
      {},
    ),
  ).resolves.toEqual(unavailable('SESSION_MISMATCH'))
  expect(request).not.toHaveBeenCalled()
})

test('failed durable claim fails before signing', async () => {
  const { context, sign, request, storage } = await prepared()
  storage.set.mockRejectedValueOnce(new Error('unavailable storage'))
  expect(await finishDelegationApproval(context, reference, {})).toEqual(
    unavailable('DELEGATION_BUSY'),
  )
  expect(sign).not.toHaveBeenCalled()
  expect(request).not.toHaveBeenCalled()
})

test('lost HTTP or durable receipt stays guarded across worker restart; do not retry', async () => {
  for (const loseReceipt of [false, true]) {
    const { context, sign, request, storage, key } = await prepared()
    if (!loseReceipt) request.mockRejectedValueOnce(new Error('transport lost'))
    else
      request.mockImplementationOnce(async () => {
        storage.set.mockRejectedValueOnce(new Error('receipt storage lost'))
        return { ok: true, json: async () => ({ tx_id: txid }) }
      })
    expect(await finishDelegationApproval(context, reference, {})).toEqual(
      unknown,
    )
    const restored = { ...context, store: createDelegationStore(storage) }
    await expect(restored.store.recover(key)).resolves.toMatchObject({
      step: 'unknown',
    })
    expect(await finishDelegationApproval(restored, reference, {})).toEqual(
      unavailable('DELEGATION_BUSY'),
    )
    expect(sign).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledTimes(1)
  }
})

test('signer cannot relay a replacement txid or a different genesis', async () => {
  const { context, sign, request } = await prepared()
  sign.mockReturnValueOnce({
    txid,
    network: { ...network, genesisId: '0'.repeat(64) },
    signedHex,
  })
  await expect(
    finishDelegationApproval(context, reference, {}),
  ).resolves.toEqual(unavailable('DELEGATION_BUILD_UNVERIFIED'))
  expect(request).not.toHaveBeenCalled()
})
