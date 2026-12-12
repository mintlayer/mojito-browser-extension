import { readConfirmedDelegationFunding } from './funding'

const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const owner = 'tmt1q8nmgnsn2cu35250rcz3ct65mp4fm08tsc5k42y3'
const change = 'tmt1qxrwc3gy2lgf4kvqwwfa388vn3cavgrqyyrgswe6'
const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const intent = { poolId, amountAtoms: '1200', network }
const wallet = {
  walletNetwork: 'testnet',
  grantNetwork: 'testnet',
  grantGenesisId: network.genesisId,
  walletAddresses: [owner, change],
}
const coin = (destination, atoms) => ({
  type: 'Transfer',
  destination,
  value: { type: 'Coin', amount: { atoms } },
})
const id = 'a'.repeat(64)
const first = {
  outpoint: { source_type: 'Transaction', source_id: id, index: 1 },
  utxo: coin(owner, '1600'),
}
const second = {
  outpoint: { source_type: 'Transaction', source_id: id, index: 0 },
  utxo: coin(change, '1800'),
}
const confirmed = {
  id,
  block_id: 'b'.repeat(64),
  confirmations: '12',
  outputs: [second.utxo, first.utxo],
}
const base = 'https://mojito-api.mintlayer.org/mintlayer/testnet'
const docs = () => ({
  '/chain/genesis': { block_id: network.genesisId },
  [`/address/${owner}/spendable-utxos`]: [first],
  [`/address/${change}/spendable-utxos`]: [second],
  [`/transaction/${id}`]: confirmed,
})
const mocked = (payloads = docs()) =>
  jest.fn(async (url) => {
    expect(url.startsWith(base + '/')).toBe(true)
    const payload = payloads[url.slice(base.length)]
    return { ok: payload !== undefined, json: async () => payload }
  })

test('rechecks genesis before address reads; verifies each exact parent output and queries shared parent once', async () => {
  const request = mocked()
  await expect(
    readConfirmedDelegationFunding(intent, wallet, request),
  ).resolves.toEqual([second, first])
  expect(request.mock.calls[0][0]).toBe(`${base}/chain/genesis`)
  expect(request).toHaveBeenCalledTimes(4)
  expect(
    request.mock.calls.every(
      ([, options]) =>
        options.method === 'GET' &&
        options.redirect === 'error' &&
        options.credentials === 'omit',
    ),
  ).toBe(true)
})

test('refuses a chain mismatch without reading any private wallet addresses', async () => {
  const request = mocked({
    ...docs(),
    '/chain/genesis': { block_id: '0'.repeat(64) },
  })
  await expect(
    readConfirmedDelegationFunding(intent, wallet, request),
  ).rejects.toMatchObject({ code: 'NETWORK_MISMATCH' })
  expect(request).toHaveBeenCalledTimes(1)
})

test.each([
  { ...confirmed, confirmations: null, block_id: null },
  { ...confirmed, confirmations: '0' },
  { ...confirmed, confirmations: '2.1' },
  { ...confirmed, id: 'c'.repeat(64) },
  { ...confirmed, outputs: [second.utxo, coin(change, '1600')] },
  { ...confirmed, outputs: [second.utxo, coin(owner, '1000')] },
])(
  'rejects unavailable, unconfirmed or mismatched parents without choosing inputs',
  async (tx) => {
    const request = mocked({ ...docs(), [`/transaction/${id}`]: tx })
    await expect(
      readConfirmedDelegationFunding(intent, wallet, request),
    ).rejects.toMatchObject({ code: 'DELEGATION_OWNERSHIP_UNVERIFIED' })
  },
)

test('discards other output types; same-chain foreign address or repeated input fails closed', async () => {
  let data = docs(),
    path = `/address/${owner}/spendable-utxos`
  data[path] = [{ ...first, utxo: { ...first.utxo, type: 'LockThenTransfer' } }]
  await expect(
    readConfirmedDelegationFunding(intent, wallet, mocked(data)),
  ).resolves.toEqual([second])
  for (const invalid of [
    [first, first],
    [{ ...first, utxo: coin(change, '1600') }],
  ]) {
    data = docs()
    data[path] = invalid
    await expect(
      readConfirmedDelegationFunding(intent, wallet, mocked(data)),
    ).rejects.toMatchObject({ code: 'DELEGATION_OWNERSHIP_UNVERIFIED' })
  }
})
