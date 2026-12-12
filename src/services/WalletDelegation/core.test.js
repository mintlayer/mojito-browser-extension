import { readDelegationContext } from './core'

const genesis =
  'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97'
const mainnetGenesis =
  '2cf01f196066bb6f3a4856deb7999294ff520f633fe48e118e8044390e409870'
const tip = 'a'.repeat(64)
const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const delegationId =
  'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4'
const owner = 'tmt1q8nmgnsn2cu35250rcz3ct65mp4fm08tsc5k42y3'
const intent = {
  network: { kind: 'testnet', genesisId: genesis },
  poolId,
  amountAtoms: '100000000001',
}
const wallet = {
  grantNetwork: 'testnet',
  walletNetwork: 'testnet',
  grantGenesisId: genesis,
  walletAddresses: [owner],
}
const details = {
  spend_destination: owner,
  pool_id: poolId,
  balance: { atoms: '2' },
  creation_block_height: 99,
}
const response = (body, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => body,
})

const mockCore = (overrides = {}) =>
  jest.fn(async (url) => {
    const path = new URL(url).pathname.replace('/mintlayer/testnet', '')
    const row = {
      '/chain/genesis': response({ block_id: genesis }),
      '/chain/tip': response({ block_height: 100, block_id: tip }),
      [`/pool/${poolId}`]: response({
        pool_id: poolId,
        staker_balance: { atoms: '4000000000000000' },
      }),
      '/feerate': response('100000000001'),
      [`/address/${owner}/delegations`]: response([
        {
          delegation_id: delegationId,
          pool_id: poolId,
          spend_destination: owner,
        },
      ]),
      [`/delegation/${delegationId}`]: response(details),
      ...overrides,
    }[path]
    if (!row) throw new Error(`Unexpected fixture path: ${path}`)
    if (typeof row === 'function') return row()
    return row
  })

test('reads the wallet-pinned network and checks pool, fee and a confirmed owned delegation', async () => {
  const request = mockCore()
  await expect(readDelegationContext(intent, wallet, request)).resolves.toEqual(
    {
      genesisId: genesis,
      tip: { height: 100, id: tip },
      feeRateAtomsPerKb: '100000000001',
      candidates: [{ delegationId, owner, balanceAtoms: '2' }],
    },
  )
  expect(request.mock.calls[0][0]).toBe(
    'https://mojito-api.mintlayer.org/mintlayer/testnet/chain/genesis',
  )
  for (const [url, options] of request.mock.calls) {
    expect(
      url.startsWith('https://mojito-api.mintlayer.org/mintlayer/testnet/'),
    ).toBe(true)
    expect(options).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    })
    expect(options).not.toHaveProperty('body')
  }
})

test('an unbound grant or an unexpected genesis never triggers wallet address reads', async () => {
  const request = mockCore({
    '/chain/genesis': response({ block_id: mainnetGenesis }),
  })
  await expect(
    readDelegationContext(intent, { ...wallet, grantGenesisId: null }, request),
  ).rejects.toMatchObject({ code: 'SESSION_MISMATCH' })
  expect(request).not.toHaveBeenCalled()
  await expect(
    readDelegationContext(intent, wallet, request),
  ).rejects.toMatchObject({ code: 'NETWORK_MISMATCH' })
  expect(request).toHaveBeenCalledTimes(1)
})

test.each([
  [
    response({ error: 'Stake pool not found' }, 404),
    'DELEGATION_POOL_NOT_FOUND',
  ],
  [
    response({ pool_id: poolId, staker_balance: { atoms: '0' } }),
    'DELEGATION_POOL_INACTIVE',
  ],
  [response({ error: 'Not found' }, 404), 'DELEGATION_CHAIN_UNAVAILABLE'],
  [response({ error: 'timeout' }, 503), 'DELEGATION_CHAIN_UNAVAILABLE'],
  [
    response({ pool_id: 'wrong', staker_balance: { atoms: '1' } }),
    'DELEGATION_CHAIN_UNAVAILABLE',
  ],
])(
  'distinguishes an eligible pool from missing, inactive or unavailable data',
  async (pool, code) => {
    const request = mockCore({ [`/pool/${poolId}`]: pool })
    await expect(
      readDelegationContext(intent, wallet, request),
    ).rejects.toMatchObject({ code })
    expect(request.mock.calls.some(([url]) => url.includes('/address/'))).toBe(
      false,
    )
  },
)

test('only a complete empty address result means no prior delegation', async () => {
  const path = `/address/${owner}/delegations`
  await expect(
    readDelegationContext(intent, wallet, mockCore({ [path]: response([]) })),
  ).resolves.toMatchObject({ candidates: [] })
  await expect(
    readDelegationContext(
      intent,
      wallet,
      mockCore({ [path]: response({ error: 'unavailable' }, 503) }),
    ),
  ).rejects.toMatchObject({ code: 'DELEGATION_CHAIN_UNAVAILABLE' })
})

test.each([
  { ...details, spend_destination: 'different-owner' },
  { ...details, pool_id: 'different-pool' },
  { ...details, creation_block_height: 100 },
])(
  'does not authorize an unrelated or not-yet-confirmed delegation',
  async (detail) => {
    await expect(
      readDelegationContext(
        intent,
        wallet,
        mockCore({ [`/delegation/${delegationId}`]: response(detail) }),
      ),
    ).rejects.toMatchObject({ code: 'DELEGATION_OWNERSHIP_UNVERIFIED' })
  },
)
