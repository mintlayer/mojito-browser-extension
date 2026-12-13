import { requestServices } from './ServicesApi'

const key = `mlsk_app_ext_${'a'.repeat(42)}A`
const hash = 'a'.repeat(64)
const lookup = (endpoint, response, options = {}) => {
  const request = jest.fn(async (url) =>
    JSON.stringify(
      url.endsWith('/meta')
        ? { network: options.network ?? 'testnet', broadcast_enabled: true }
        : response,
    ),
  )
  const result = requestServices({
    key,
    network: 'testnet',
    endpoint,
    request,
    ...options,
  })
  return { request, result }
}

const results = (...entries) => ({ results: entries })

test.each([
  ['testnet', 'https://testnet-api.services.mintlayer.org'],
  ['mainnet', 'https://api.services.mintlayer.org'],
])(
  'normalizes the %s public tip without sending a key',
  async (network, origin) => {
    const { request, result } = lookup(
      '/chain/tip',
      {
        tip_height: 123,
        tip_id: hash,
      },
      { network },
    )
    await expect(result).resolves.toBe(
      JSON.stringify({ block_height: 123, block_id: hash }),
    )
    expect(request).toHaveBeenCalledWith(`${origin}/v1/chain/tip`, null, {})
  },
)

test('maps keyed spendable UTXOs and preserves the flat v2 result', async () => {
  const u = {
    outpoint: { index: 0 },
    utxo: { value: { amount: { atoms: '9007199254740993' } } },
  }
  const { request, result } = lookup(
    '/batch',
    results({ address: 'a', data: [u] }, { address: 'b', data: [] }),
    {
      body: JSON.stringify({
        ids: ['a', 'b'],
        type: '/address/:address/spendable-utxos',
        network: 1,
      }),
    },
  )
  await expect(result).resolves.toBe(JSON.stringify({ results: [u] }))
  expect(request).toHaveBeenCalledWith(
    'https://testnet-api.services.mintlayer.org/v1/wallet/utxos',
    JSON.stringify({ addresses: ['a', 'b'], spendable_only: true }),
    { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  )
})

test('never returns a partial balance or spends from a misordered response', async () => {
  await expect(
    lookup('/address/a', results({ address: 'b', data: {} })).result,
  ).rejects.toThrow('result')
  await expect(
    lookup(
      '/address/a',
      results({ address: 'a', error: { code: 'upstream_unavailable' } }),
    ).result,
  ).rejects.toThrow('upstream_unavailable')
  await expect(
    lookup(
      '/batch',
      {},
      {
        body: JSON.stringify({
          ids: ['a'],
          type: '/address/:address',
          network: 0,
        }),
      },
    ).result,
  ).rejects.toThrow('network')
})

test('identifies unused accounts and maps v1 fee and order envelopes', async () => {
  const data = {
    coin_balance: { atoms: '0' },
    locked_coin_balance: { atoms: '0' },
    tokens: [],
    transaction_history: [],
  }
  await expect(
    lookup('/address/a', results({ address: 'a', data })).result,
  ).resolves.toBe(JSON.stringify({ ...data, unused: true }))
  await expect(
    lookup('/feerate', { feerate: '4100000000' }).result,
  ).resolves.toBe('"4100000000"')
  await expect(
    lookup('/order/pair/Coin_token', { pair: 'Coin_token', orders: [] }).result,
  ).resolves.toBe('[]')
})

test.each([
  [
    '/address/a/delegations',
    'batch-data',
    { addresses: ['a'], include: ['delegations'] },
    { address: 'a', data: { delegations: [] } },
    [],
  ],
  [
    '/delegation/d',
    'delegation-details',
    { delegation_ids: ['d'] },
    { delegation_id: 'd', data: { creation_block_height: 3 } },
    { creation_block_height: 3 },
  ],
  [
    '/chain/3',
    'block-hashes',
    { heights: [3] },
    { height: 3, data: { block_id: hash } },
    hash,
  ],
  [
    '/block/b',
    'blocks',
    { block_ids: ['b'] },
    { block_id: 'b', data: { header: { timestamp: { timestamp: 123 } } } },
    { header: { timestamp: { timestamp: 123 } } },
  ],
  [
    '/pool/p',
    'pools',
    { pool_ids: ['p'] },
    { pool_id: 'p', data: { pledge: { atoms: '2' } } },
    { pledge: { atoms: '2' } },
  ],
  [
    '/order/o',
    'orders',
    { order_ids: ['o'] },
    { order_id: 'o', data: { ask_balance: { atoms: '3' } } },
    { ask_balance: { atoms: '3' } },
  ],
])(
  'unpacks the targeted %s result',
  async (endpoint, route, body, row, expected) => {
    const { request, result } = lookup(endpoint, results(row))
    await expect(result).resolves.toBe(JSON.stringify(expected))
    expect(request.mock.calls[0].slice(0, 2)).toEqual([
      `https://testnet-api.services.mintlayer.org/v1/wallet/${route}`,
      JSON.stringify(body),
    ])
  },
)

test('chunks a large wallet batch without crossing the network or the API cap', async () => {
  const ids = Array.from({ length: 101 }, (_, i) => `address-${i}`)
  const request = jest.fn(async (_url, body) =>
    JSON.stringify(
      results(
        ...JSON.parse(body).addresses.map((address) => ({ address, data: [] })),
      ),
    ),
  )
  const { result } = lookup(
    '/batch',
    {},
    {
      body: JSON.stringify({
        ids,
        type: '/address/:address/all-utxos',
        network: 1,
      }),
      request,
    },
  )
  await expect(result).resolves.toBe('{"results":[]}')
  expect(
    request.mock.calls.map(([url, body]) => [
      url,
      JSON.parse(body).addresses.length,
    ]),
  ).toEqual([
    ['https://testnet-api.services.mintlayer.org/v1/wallet/utxos', 100],
    ['https://testnet-api.services.mintlayer.org/v1/wallet/utxos', 1],
  ])
})

test('submits once with the v1 signed-hex envelope and maps the receipt', async () => {
  const { request, result } = lookup(
    '/transaction',
    { txid: hash },
    { body: 'A0f1' },
  )
  await expect(result).resolves.toBe(JSON.stringify({ tx_id: hash }))
  expect(request).toHaveBeenCalledTimes(2)
  expect(request).toHaveBeenNthCalledWith(
    1,
    'https://testnet-api.services.mintlayer.org/v1/meta',
    null,
    {},
  )
  expect(request.mock.calls[1][0]).toBe(
    'https://testnet-api.services.mintlayer.org/v1/wallet/transactions',
  )
  expect(request.mock.calls[1][1]).toBe('{"transaction":"A0f1"}')
  const reject = jest
    .fn()
    .mockResolvedValueOnce('{"network":"testnet","broadcast_enabled":true}')
    .mockRejectedValueOnce(new Error('unavailable'))
  await expect(
    lookup('/transaction', {}, { body: '00', request: reject }).result,
  ).rejects.toThrow('unavailable')
  expect(reject).toHaveBeenCalledTimes(2)
})

test.each([
  [{ network: 'testnet', broadcast_enabled: false }, 'submission is disabled'],
  [{ network: 'mainnet', broadcast_enabled: true }, 'network mismatch'],
])(
  'does not send a transaction when Services metadata disallows it',
  async (meta, error) => {
    const request = jest.fn().mockResolvedValue(JSON.stringify(meta))
    await expect(
      lookup('/transaction', {}, { body: '00', request }).result,
    ).rejects.toThrow(error)
    expect(request.mock.calls).toEqual([
      ['https://testnet-api.services.mintlayer.org/v1/meta', null, {}],
    ])
  },
)

test('looks up arbitrary IDs anonymously in groups of twenty and preserves the raw body', async () => {
  const txids = Array.from({ length: 21 }, (_, i) =>
    i.toString(16).padStart(64, '0'),
  )
  const tx = (id) => ({
    id,
    block_id: hash,
    confirmations: '12',
    timestamp: '1712345678',
    version_byte: 1,
    flags: 0,
    is_replaceable: false,
    fee: { atoms: '800', decimal: '0.000000008' },
    inputs: [
      {
        input: {
          input_type: 'AccountCommand',
          command: 'FillOrder',
          order_id: 'fixture',
          fill_atoms: { atoms: '90071992547409930001' },
        },
        utxo: null,
      },
      {
        input: {
          input_type: 'UTXO',
          source_type: 'Transaction',
          source_id: hash,
          index: 2,
        },
        utxo: {
          type: 'Transfer',
          destination: 'fixture',
          value: { type: 'Coin', amount: { atoms: '90071992547409930001' } },
        },
      },
    ],
    outputs: [
      {
        type: 'Transfer',
        destination: 'fixture',
        value: { type: 'Coin', amount: { atoms: '800' } },
      },
      {
        type: 'Htlc',
        value: {
          type: 'TokenV1',
          token_id: 'fixture',
          amount: { atoms: '90071992547409930001' },
        },
        htlc: {
          secret: null,
          secret_hash: { hex: 'ab'.repeat(20), string: null },
          spend_key: 'fixture',
          refund_key: 'fixture',
          refund_timelock: { type: 'ForBlockCount', content: 20 },
        },
      },
    ],
  })
  const request = jest.fn(async (_url, wire) =>
    JSON.stringify(
      results(
        ...JSON.parse(wire).txids.map((txid) => ({ txid, data: tx(txid) })),
      ),
    ),
  )
  const { result } = lookup(
    '/batch',
    {},
    {
      body: JSON.stringify({
        type: '/transaction/:txid',
        ids: txids.map((id) => id.toUpperCase()),
        network: 1,
      }),
      request,
    },
  )
  await expect(result).resolves.toBe(JSON.stringify(results(...txids.map(tx))))
  expect(request.mock.calls).toEqual(
    [txids.slice(0, 20), txids.slice(20)].map((ids) => [
      'https://testnet-api.services.mintlayer.org/v1/wallet/transaction-details',
      JSON.stringify({ txids: ids }),
      { 'Content-Type': 'application/json' },
    ]),
  )
})

test('a missing or mismatched raw transaction never masquerades as a success', async () => {
  const body = JSON.stringify({
    type: '/transaction/:txid',
    ids: [hash],
    network: 1,
  })
  await expect(
    lookup(
      '/batch',
      results({
        txid: hash,
        error: { code: 'not_found', message: 'not found' },
      }),
      { body },
    ).result,
  ).rejects.toThrow('not_found')
  await expect(
    lookup(
      `/transaction/${hash}`,
      results({
        txid: hash,
        data: { id: 'b'.repeat(64), inputs: [], outputs: [] },
      }),
    ).result,
  ).rejects.toThrow('result')
  const malformed = lookup('/transaction/not-a-hash', {})
  await expect(malformed.result).rejects.toThrow(
    'Invalid Mintlayer transaction ID',
  )
  expect(malformed.request).not.toHaveBeenCalled()
})

test('uses legacy only for known Mainnet gaps and Mainnet broadcasts', async () => {
  for (const endpoint of [
    '/token/id',
    '/nft/id',
    '/order',
    '/pool/p/delegations',
    '/address/a/token-authority',
  ]) {
    const mainnet = lookup(endpoint, {}, { network: 'mainnet' })
    await expect(mainnet.result).resolves.toBeNull()
    expect(mainnet.request).not.toHaveBeenCalled()
    const testnet = lookup(endpoint, {})
    await expect(testnet.result).rejects.toThrow(
      'not available on Testnet Services API',
    )
    expect(testnet.request).not.toHaveBeenCalled()
  }
  const mainnet = lookup('/transaction', {}, { network: 'mainnet', body: '00' })
  await expect(mainnet.result).resolves.toBeNull()
  expect(mainnet.request).not.toHaveBeenCalled()
  await expect(lookup('/new-or-unrecognized', {}).result).rejects.toThrow(
    'Unsupported Mintlayer API route',
  )
  await expect(
    lookup('/chain/tip', {}, { network: 'unknown' }).result,
  ).rejects.toThrow('network')
  await expect(
    lookup('/address/id', {}, { key: `mlsk_live_${'a'.repeat(43)}` }).result,
  ).rejects.toThrow('app key')
})
