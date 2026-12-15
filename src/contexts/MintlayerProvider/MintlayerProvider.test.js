import { useContext } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'

import { AccountContext, SettingsContext } from '@Contexts'
import { Mintlayer } from '@APIs'

import { MintlayerContext, MintlayerProvider } from './MintlayerProvider'

jest.mock('@APIs', () => {
  const actual = jest.requireActual('@APIs')
  return {
    ...actual,
    Mintlayer: {
      ...actual.Mintlayer,
      batchRequestMintlayer: jest.fn(),
      getFeesEstimates: jest.fn().mockResolvedValue('1000'),
      getChainTip: jest.fn().mockResolvedValue('{"block_height":739705}'),
      getTokensData: jest.fn(),
      getNftsData: jest
        .fn()
        .mockResolvedValue({ tokensData: {}, excludedTokenIds: {} }),
      getAllTokensData: jest.fn().mockResolvedValue([]),
      cancelAllRequests: jest.fn(),
    },
  }
})

const POOL = 'tpool1pool'
const pool = {
  staker_balance: { atoms: '500', decimal: '0.000000005' },
  margin_ratio_per_thousand: '10%',
  id: POOL,
}

const answers = (blockStats) => (ids, type) => {
  const { MINTLAYER_ENDPOINTS: E } = jest.requireActual('@APIs').Mintlayer
  if (type === E.GET_ADDRESS_DELEGATIONS) {
    return [
      {
        delegation_id: 'd1',
        pool_id: POOL,
        balance: { atoms: '100', decimal: '0.000000001' },
      },
    ]
  }
  if (type === E.GET_DELEGATION) {
    return [{ creation_block_height: 10, pool_id: POOL }]
  }
  if (type === E.GET_BLOCK_HASH) return ['hash']
  if (type === E.GET_BLOCK_DATA) {
    return [{ height: 10, header: { timestamp: { timestamp: 1000 } } }]
  }
  if (type === E.GET_POOL_DATA) return [pool]
  if (type.startsWith(E.GET_POOL_BLOCK_STATS)) return blockStats(ids, type)
  return []
}

const Delegations = () => {
  const { mlDelegationList } = useContext(MintlayerContext)
  return <pre data-testid="delegations">{JSON.stringify(mlDelegationList)}</pre>
}

const renderProvider = () =>
  render(
    <AccountContext.Provider
      value={{
        accountID: 'acc',
        accountName: 'Main',
        addresses: {
          mlAddresses: {
            mlReceivingAddresses: ['tmt1receive'],
            mlChangeAddresses: ['tmt1change'],
          },
        },
      }}
    >
      <SettingsContext.Provider value={{ networkType: 'testnet' }}>
        <MintlayerProvider>
          <Delegations />
        </MintlayerProvider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

const delegations = () =>
  JSON.parse(screen.getByTestId('delegations').textContent)

beforeEach(() => {
  localStorage.clear()
  jest.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  console.log.mockRestore()
})

test('gives each delegation its pool and the blocks it made this month', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(2_000_000_000_000)
  Mintlayer.batchRequestMintlayer.mockImplementation(({ ids, type }) =>
    Promise.resolve(
      answers((poolIds) => [
        { id: poolIds[0], block_count: 7 },
        { id: 'tpool1broken', error: 'Invalid pool Id' },
      ])(ids, type),
    ),
  )

  renderProvider()

  await waitFor(() => expect(delegations()).toHaveLength(1))
  expect(delegations()[0]).toMatchObject({
    delegation_id: 'd1',
    pool,
    pool_block_count: 7,
    decommissioned: false,
    creation_time: 1000,
  })
  expect(Mintlayer.batchRequestMintlayer).toHaveBeenCalledWith({
    ids: [POOL],
    type: `/pool/:address/block-stats?from=${2_000_000_000 - 2_592_000}&to=2000000000`,
  })
  Date.now.mockRestore()
})

test('keeps the delegations when the blocks cannot be counted', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  Mintlayer.batchRequestMintlayer.mockImplementation(({ ids, type }) =>
    type.includes('block-stats')
      ? Promise.reject(new Error('stats down'))
      : Promise.resolve(answers(() => [])(ids, type)),
  )

  renderProvider()

  await waitFor(() => expect(delegations()).toHaveLength(1))
  expect(delegations()[0].pool_block_count).toBeNull()
  expect(delegations()[0].pool).toEqual(pool)
  expect(console.error).toHaveBeenCalledWith(new Error('stats down'))
  console.error.mockRestore()
})

test('names no pool the server said nothing of', async () => {
  Mintlayer.batchRequestMintlayer.mockImplementation(({ ids, type }) => {
    const { MINTLAYER_ENDPOINTS: E } = jest.requireActual('@APIs').Mintlayer
    if (type === E.GET_POOL_DATA) return Promise.resolve([])
    return Promise.resolve(answers(() => [])(ids, type))
  })

  renderProvider()

  await waitFor(() => expect(delegations()).toHaveLength(1))
  expect(delegations()[0].pool).toBeNull()
  expect(delegations()[0].pool_block_count).toBeNull()
})

test('learns the decimals of a token it is asked about, once', async () => {
  Mintlayer.batchRequestMintlayer.mockResolvedValue([])
  Mintlayer.getTokensData.mockResolvedValue({
    tmltk1new: { token_ticker: { string: 'NEW' }, number_of_decimals: 4 },
    tmltk1missing: {},
  })
  let context
  const Peek = () => {
    context = useContext(MintlayerContext)
    return null
  }
  render(
    <AccountContext.Provider value={{ accountID: '', addresses: {} }}>
      <SettingsContext.Provider value={{ networkType: 'testnet' }}>
        <MintlayerProvider>
          <Peek />
        </MintlayerProvider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

  await act(async () => {
    await context.loadTokensData(['tmltk1new', 'tmltk1missing'])
  })
  expect(Mintlayer.getTokensData).toHaveBeenCalledWith([
    'tmltk1new',
    'tmltk1missing',
  ])
  expect(context.allNetworkTokensData).toStrictEqual([
    { token_id: 'tmltk1new', symbol: 'NEW', number_of_decimals: 4 },
  ])

  const before = context.allNetworkTokensData
  await act(async () => {
    await context.loadTokensData(['tmltk1new'])
  })
  expect(context.allNetworkTokensData).toBe(before)
})

test('keeps the tokens it learnt about when the wallet refreshes', async () => {
  localStorage.setItem('unlockedAccount', JSON.stringify({ name: 'Main' }))
  Mintlayer.batchRequestMintlayer.mockImplementation(({ ids, type }) =>
    Promise.resolve(answers(() => [])(ids, type)),
  )
  Mintlayer.getTokensData.mockResolvedValue({
    tmltk1new: { token_ticker: { string: 'NEW' }, number_of_decimals: 4 },
  })
  Mintlayer.getAllTokensData.mockResolvedValue([
    { token_id: 'tmltk1dex', symbol: 'DEX', number_of_decimals: 8 },
  ])
  let context
  const Peek = () => {
    context = useContext(MintlayerContext)
    return null
  }
  render(
    <AccountContext.Provider
      value={{
        accountID: 'acc',
        accountName: 'Main',
        addresses: {
          mlAddresses: {
            mlReceivingAddresses: ['tmt1receive'],
            mlChangeAddresses: ['tmt1change'],
          },
        },
      }}
    >
      <SettingsContext.Provider value={{ networkType: 'testnet' }}>
        <MintlayerProvider>
          <Peek />
        </MintlayerProvider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

  await act(async () => {
    await context.loadTokensData(['tmltk1new'])
  })
  await waitFor(
    () =>
      expect(context.dexTokensData).toStrictEqual([
        { token_id: 'tmltk1dex', symbol: 'DEX', number_of_decimals: 8 },
      ]),
    { timeout: 4000 },
  )
  expect(context.allNetworkTokensData).toStrictEqual([
    { token_id: 'tmltk1dex', symbol: 'DEX', number_of_decimals: 8 },
    { token_id: 'tmltk1new', symbol: 'NEW', number_of_decimals: 4 },
  ])
})

test('counts what waits for a block as gone, and forgets what is in one', async () => {
  const { MINTLAYER_ENDPOINTS: E } = jest.requireActual('@APIs').Mintlayer
  const now = Date.now()
  const pending = (txid, ago, fields) => ({
    accountId: '1',
    network: 'testnet',
    txid,
    at: now - ago,
    kind: 'sent',
    to: 'tmt1payee',
    asset: 'ml',
    atoms: '0',
    decimals: 11,
    fee: '0',
    spent: [],
    ...fields,
  })
  const notes = [
    pending('tx-done', 500, { atoms: '999', fee: '999' }),
    pending('tx-wait', 1000, {
      atoms: '300',
      fee: '20',
      spent: [{ source_id: 's1', index: 0 }],
    }),
    pending('tx-tok', 2000, {
      asset: 'tmltk1tok',
      atoms: '150',
      decimals: 2,
      more: [{ asset: 'tmltk1nft', atoms: '1', decimals: 0 }],
      fee: '10',
      spent: [{ source_id: 's3', index: 0 }],
    }),
    pending('tx-deleg', 3000, {
      kind: 'delegation-created',
      to: 'tpool1new',
      fee: '5',
    }),
    pending('tx-in', 4000, {
      kind: 'withdrawn',
      to: 'd1',
      atoms: '1000',
      fee: '7',
    }),
    pending('tx-other', 100, { accountId: '12', atoms: '400' }),
  ]
  localStorage.setItem('unlockedAccount', JSON.stringify({ name: 'Main' }))
  localStorage.setItem('ml_pending_transactions', JSON.stringify(notes))
  const addressData = (id, coins, history, tokens) => ({
    id,
    coin_balance: { atoms: coins, decimal: '0' },
    locked_coin_balance: { atoms: '0', decimal: '0' },
    transaction_history: history,
    tokens,
  })
  const spendable = [
    { outpoint: { source_id: 's1', index: 0 }, utxo: { value: {} } },
    { outpoint: { source_id: 's2', index: 0 }, utxo: { value: {} } },
    { outpoint: { source_id: 's3', index: 0 }, utxo: { type: 'IssueNft' } },
    { outpoint: { source_id: 's4', index: 0 }, utxo: { type: 'IssueNft' } },
  ]
  Mintlayer.batchRequestMintlayer.mockImplementation(({ ids, type }) => {
    if (type === E.GET_ADDRESS_DATA) {
      return Promise.resolve(
        ids[0] === 'tmt1receive'
          ? [
              addressData(
                'tmt1receive',
                '1000',
                ['tx-done'],
                [
                  {
                    token_id: 'tmltk1tok',
                    amount: { atoms: '500', decimal: '5' },
                  },
                  {
                    token_id: 'tmltk1nft',
                    amount: { atoms: '1', decimal: '1' },
                  },
                  {
                    token_id: 'tmltk1nft2',
                    amount: { atoms: '1', decimal: '1' },
                  },
                ],
              ),
            ]
          : [addressData('tmt1change', '0', [], [])],
      )
    }
    if (type === E.GET_ADDRESS_SPENDABLE_UTXO) return Promise.resolve(spendable)
    return Promise.resolve(answers(() => [])(ids, type))
  })
  Mintlayer.getTokensData.mockResolvedValue({
    tmltk1tok: { token_ticker: { string: 'TOK' }, number_of_decimals: 2 },
  })
  let context
  const Peek = () => {
    context = useContext(MintlayerContext)
    return null
  }
  render(
    <AccountContext.Provider
      value={{
        accountID: 1,
        addresses: {
          mlAddresses: {
            mlReceivingAddresses: ['tmt1receive'],
            mlChangeAddresses: ['tmt1change'],
          },
        },
      }}
    >
      <SettingsContext.Provider value={{ networkType: 'testnet' }}>
        <MintlayerProvider>
          <Peek />
        </MintlayerProvider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

  await waitFor(() => expect(context.utxos).toHaveLength(1), {
    timeout: 4000,
  })
  await waitFor(() => expect(context.mlDelegationList).toHaveLength(2))

  expect(context.balance).toBe(665 / 1e11)
  expect(context.tokenBalances.tmltk1tok.balance).toBe(3.5)
  expect(Mintlayer.getNftsData).toHaveBeenCalledWith(['tmltk1nft2'])
  expect(context.utxos).toEqual([spendable[1]])
  expect(context.nftInitialUtxos).toEqual([spendable[3]])
  expect(context.transactions.map(({ txid }) => txid)).toEqual([
    'tx-wait',
    'tx-tok',
    'tx-deleg',
    'tx-in',
  ])
  expect(context.transactions[1]).toMatchObject({
    kind: 'sent',
    value: '1.5',
    token_id: 'tmltk1tok',
    at: now - 2000,
  })
  expect(
    JSON.parse(localStorage.getItem('ml_pending_transactions')).map(
      ({ txid }) => txid,
    ),
  ).toEqual(['tx-wait', 'tx-tok', 'tx-deleg', 'tx-in', 'tx-other'])
  expect(context.mlDelegationList[0]).toEqual({
    type: 'Unconfirmed',
    poolId: 'tpool1new',
    txid: 'tx-deleg',
  })
  expect(context.mlDelegationList[1].delegation_id).toBe('d1')
})
