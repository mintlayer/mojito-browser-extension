import Decimal from 'decimal.js'

import { LocalStorageService } from '@Storage'
import {
  COIN,
  DELEGATION_WAITING,
  PENDING_EXPIRES_MS,
  WITHDRAWAL_WAITING,
  addPending,
  comesIn,
  delegationWaiting,
  forgetPending,
  leavingOf,
  lessAtoms,
  lessUnits,
  noteOf,
  notePending,
  pendingDelegations,
  pendingRows,
  readPending,
  unspentBy,
  withdrawalWaiting,
} from './Pending'

const KEY = 'ml_pending_transactions'
const OWN = { receiving: ['r1', 'r2'], change: ['c1'] }
const DECIMALS = new Map([
  ['tkn', 2],
  ['other', 6],
])

const note = (fields = {}) => ({
  accountId: 'acc',
  network: 'testnet',
  txid: 'tx1',
  at: 1000,
  kind: 'sent',
  to: 'tmt1payee',
  asset: COIN,
  atoms: '500',
  decimals: 11,
  fee: '20',
  spent: [{ source_id: 's', index: 0 }],
  ...fields,
})
const stored = () => JSON.parse(localStorage.getItem(KEY))
const store = (notes) => localStorage.setItem(KEY, JSON.stringify(notes))

const coin = (atoms) => ({ type: 'Coin', amount: { atoms: String(atoms) } })
const token = (atoms, tokenId = 'tkn') => ({
  type: 'TokenV1',
  token_id: tokenId,
  amount: { atoms: String(atoms) },
})
const utxoInput = (index, value, destination = 'r1', type = 'Transfer') => ({
  input: { input_type: 'UTXO', source_id: 'src', index },
  utxo: { type, destination, value },
})
const transfer = (destination, value, type = 'Transfer') => ({
  type,
  destination,
  value,
})

beforeEach(() => {
  localStorage.clear()
  jest.restoreAllMocks()
})

describe('what comes in', () => {
  it('is a withdrawal and coins received, nothing else', () => {
    expect(comesIn('withdrawn')).toBe(true)
    expect(comesIn('received')).toBe(true)
    expect(comesIn('sent')).toBe(false)
    expect(comesIn('order-concluded')).toBe(false)
  })
})

describe('readPending', () => {
  it('reads nothing where nothing was noted', () => {
    expect(readPending('acc', 'testnet', 1000)).toEqual([])
  })

  it('reads nothing from a list that is not one', () => {
    store({ txid: 'tx1' })
    expect(readPending('acc', 'testnet', 1000)).toEqual([])
  })

  it('reads the account’s notes on the network, the expired left out', () => {
    const kept = note()
    const lastMoment = note({ txid: 'tx2', at: 2000 })
    store([
      kept,
      lastMoment,
      note({ txid: 'other-account', accountId: 'acc2' }),
      note({ txid: 'other-network', network: 'mainnet' }),
      note({ txid: 'expired', at: 999 }),
    ])

    expect(readPending('acc', 'testnet', 1000 + PENDING_EXPIRES_MS)).toEqual([
      lastMoment,
    ])
    expect(
      readPending('acc', 'testnet', 1000 + PENDING_EXPIRES_MS - 1),
    ).toEqual([kept, lastMoment])
  })

  it('reads the clock when it is not told the time', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1000 + PENDING_EXPIRES_MS)
    store([note(), note({ txid: 'tx2', at: 1001 })])

    expect(readPending('acc', 'testnet').map(({ txid }) => txid)).toEqual([
      'tx2',
    ])
  })

  it('knows an account by its number as well', () => {
    store([note({ accountId: '1' }), note({ txid: 'tx2', accountId: '12' })])

    expect(readPending(1, 'testnet', 1000)).toEqual([note({ accountId: '1' })])
  })

  it.each([
    ['no account', { accountId: 1 }],
    ['no network', { network: null }],
    ['no id', { txid: undefined }],
    ['no time', { at: '1000' }],
    ['a time that is not one', { at: Infinity }],
    ['a kind it does not know', { kind: 'gift' }],
    ['no kind', { kind: 'toString' }],
    ['a recipient that is not one', { to: 5 }],
    ['no asset', { asset: null }],
    ['atoms that are not a count', { atoms: '-5' }],
    ['atoms with more than digits', { atoms: '5x' }],
    ['atoms that are a number', { atoms: 5 }],
    ['places that are not whole', { decimals: 1.5 }],
    ['places below none', { decimals: -1 }],
    ['places past what a token has', { decimals: 19 }],
    ['a fee that is not a count', { fee: '0.2' }],
    ['no spent coins', { spent: undefined }],
    ['other assets that are not a list', { more: {} }],
    [
      'another asset that is not one',
      {
        more: [
          { asset: 'tkn', atoms: '1', decimals: 2 },
          { asset: 'tkn', atoms: '1', decimals: 'two' },
        ],
      },
    ],
    ['another asset that is nothing', { more: [null] }],
  ])('leaves out a note with %s', (_, fields) => {
    store([note(fields), null])
    expect(readPending('acc', 'testnet', 1000)).toEqual([])
  })

  it('keeps a note with no recipient, as many places as a token has, and other assets', () => {
    const full = note({
      to: null,
      decimals: 18,
      more: [{ asset: 'tkn', atoms: '0', decimals: 0 }],
    })
    store([full])
    expect(readPending('acc', 'testnet', 1000)).toEqual([full])
  })
})

describe('addPending', () => {
  it('starts the list', () => {
    addPending(note())
    expect(stored()).toEqual([note()])
  })

  it('adds to the end, and one noted again gives way to the new one', () => {
    store([
      note(),
      note({ txid: 'tx2' }),
      { broken: true },
      note({ txid: 'tx3', network: 7 }),
    ])
    addPending(note({ atoms: '7' }))

    expect(stored()).toEqual([note({ txid: 'tx2' }), note({ atoms: '7' })])
  })
})

describe('forgetPending', () => {
  it('forgets those named and those expired, of every account', () => {
    store([
      note(),
      note({ txid: 'tx2', accountId: 'acc2' }),
      note({ txid: 'tx3', at: 5000 }),
      note({ txid: 'tx4', accountId: 'acc2', at: 5000 }),
      'broken',
    ])

    forgetPending(['tx3'], 1000 + PENDING_EXPIRES_MS)

    expect(stored()).toEqual([
      note({ txid: 'tx4', accountId: 'acc2', at: 5000 }),
    ])
  })

  it('reads the clock when it is not told the time', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1000 + PENDING_EXPIRES_MS)
    store([note(), note({ txid: 'tx2', at: 5000 })])

    forgetPending([])

    expect(stored()).toEqual([note({ txid: 'tx2', at: 5000 })])
  })

  it('writes nothing when nothing goes', () => {
    store([note()])
    const write = jest.spyOn(LocalStorageService, 'setItem')

    forgetPending(['tx9'], 1000)

    expect(write).not.toHaveBeenCalled()
    expect(stored()).toEqual([note()])
  })

  it('leaves alone a list that is not one', () => {
    store({ txid: 'tx1' })
    const write = jest.spyOn(LocalStorageService, 'setItem')

    forgetPending(['tx1'], 1000)

    expect(write).not.toHaveBeenCalled()
  })
})

describe('noteOf', () => {
  const spentOf = (...indexes) =>
    indexes.map((index) => ({ source_id: 'src', index }))

  it('notes coins paid to someone, less the change and the fee', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(1000)), utxoInput(1, coin(300), 'c1')],
          outputs: [
            transfer('tmt1payee', coin(600)),
            transfer('c1', coin(650)),
          ],
          fee: { atoms: '999' },
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'sent',
      to: 'tmt1payee',
      asset: COIN,
      atoms: '600',
      decimals: 11,
      fee: '50',
      spent: spentOf(0, 1),
    })
  })

  it('notes a token paid to someone, the ML only paying the fee', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, token(150)), utxoInput(1, coin(100))],
          outputs: [
            transfer('tmt1payee', token(120)),
            transfer('r2', token(30)),
            transfer('c1', coin(90)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'sent',
      to: 'tmt1payee',
      asset: 'tkn',
      atoms: '120',
      decimals: 2,
      fee: '10',
      spent: spentOf(0, 1),
    })
  })

  it('notes each asset it pays out, ML first, a token it has no places for counted whole', () => {
    expect(
      noteOf(
        {
          inputs: [
            utxoInput(0, token(40, 'unknown')),
            utxoInput(1, token(50)),
            utxoInput(2, coin(100)),
          ],
          outputs: [
            transfer('tmt1payee', token(40, 'unknown')),
            transfer('tmt1payee', token(50)),
            transfer('tmt1payee', coin(60)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'sent',
      to: 'tmt1payee',
      asset: COIN,
      atoms: '60',
      decimals: 11,
      more: [
        { asset: 'unknown', atoms: '40', decimals: 0 },
        { asset: 'tkn', atoms: '50', decimals: 2 },
      ],
      fee: '40',
      spent: spentOf(0, 1, 2),
    })
  })

  it('notes the ML first when it pays ML and tokens alike', () => {
    const { asset, more } = noteOf(
      {
        inputs: [utxoInput(0, coin(100)), utxoInput(1, token(50))],
        outputs: [
          transfer('tmt1payee', token(50)),
          transfer('tmt1payee', coin(60)),
        ],
        fee: { atoms: '40' },
      },
      OWN,
      DECIMALS,
    )
    expect(asset).toBe(COIN)
    expect(more).toEqual([{ asset: 'tkn', atoms: '50', decimals: 2 }])
  })

  it('notes a delegation made as a payment of nothing to its pool', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(100))],
          outputs: [
            {
              type: 'CreateDelegationId',
              pool_id: 'tpool1x',
              destination: 'r1',
            },
            transfer('c1', coin(90)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'delegation-created',
      to: 'tpool1x',
      asset: COIN,
      atoms: '0',
      decimals: 11,
      fee: '10',
      spent: spentOf(0),
    })
  })

  it('notes coins put into a delegation as paid to it', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(1000))],
          outputs: [
            {
              type: 'DelegateStaking',
              delegation_id: 'tdelg1x',
              amount: { atoms: '700' },
            },
            transfer('c1', coin(290)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({
      kind: 'delegated',
      to: 'tdelg1x',
      asset: COIN,
      atoms: '700',
      fee: '10',
    })
  })

  it('notes coins taken out of a delegation as what comes back, locked', () => {
    expect(
      noteOf(
        {
          inputs: [
            {
              input: {
                input_type: 'Account',
                account_type: 'DelegationBalance',
                delegation_id: 'tdelg1x',
                amount: { atoms: '500' },
              },
            },
          ],
          outputs: [transfer('r1', coin(490), 'LockThenTransfer')],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'withdrawn',
      to: 'tdelg1x',
      asset: COIN,
      atoms: '490',
      decimals: 11,
      fee: '10',
      spent: [],
    })
  })

  it('notes a withdrawal that brings back nothing as nothing', () => {
    expect(
      noteOf(
        {
          inputs: [
            {
              input: {
                input_type: 'Account',
                account_type: 'DelegationBalance',
                delegation_id: 'tdelg1x',
                amount: { atoms: '500' },
              },
            },
          ],
          outputs: [],
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({ kind: 'withdrawn', atoms: '0', fee: '500' })
  })

  it('notes what a hash lock pays the wallet as received, from no one', () => {
    expect(
      noteOf(
        {
          inputs: [
            {
              input: { input_type: 'UTXO', source_id: 'htlc', index: 3 },
              utxo: {
                type: 'Htlc',
                value: token(80),
                htlc: { spend_key: 'r1', refund_key: 'tmt1them' },
              },
            },
          ],
          outputs: [
            transfer('r1', token(80)),
            transfer('r2', coin(0)),
            transfer('tmt1them', coin(5)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'received',
      to: null,
      asset: 'tkn',
      atoms: '80',
      decimals: 2,
      fee: '0',
      spent: [{ source_id: 'htlc', index: 3 }],
    })
  })

  it('leaves out of what the wallet pays the coins of an input that is not its own', () => {
    expect(
      noteOf(
        {
          inputs: [
            utxoInput(0, coin(1000), 'tmt1them'),
            utxoInput(1, coin(100)),
          ],
          outputs: [transfer('tmt1payee', coin(1050))],
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({
      kind: 'sent',
      atoms: '50',
      fee: '50',
      spent: spentOf(0, 1),
    })
  })

  it('counts nothing for an input whose value it cannot read', () => {
    expect(
      noteOf(
        {
          inputs: [
            utxoInput(0, { amount: { atoms: 'many' } }),
            utxoInput(1, coin(100)),
            utxoInput(2, undefined),
            utxoInput(3, { type: 'Coin' }),
            { input: { input_type: 'UTXO', source_id: 'src', index: 4 } },
            { input: null },
            null,
          ],
          outputs: [
            transfer('c1', { amount: {} }),
            transfer('c1', undefined),
            null,
            transfer('tmt1payee', coin(90)),
          ],
          fee: { atoms: '10' },
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({
      kind: 'sent',
      atoms: '90',
      fee: '10',
      spent: spentOf(0, 1, 2, 3, 4),
    })
  })

  it('takes nothing back from an output that only names the wallet', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(100))],
          outputs: [
            {
              type: 'CreateDelegationId',
              pool_id: 'tpool1x',
              destination: 'r1',
              value: coin(50),
            },
            transfer('tmt1payee', coin(20)),
            transfer('c1', coin(30)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({
      kind: 'delegation-created',
      atoms: '20',
      fee: '50',
    })
  })

  it('takes nothing back from what pays the wallet some other way', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(100))],
          outputs: [
            { type: 'Htlc', destination: 'r1', value: coin(60) },
            transfer('c1', coin(30)),
          ],
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({ kind: 'other', atoms: '60', fee: '10' })
  })

  it('takes back what returns to the wallet locked', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(100))],
          outputs: [transfer('r2', coin(95), 'LockThenTransfer')],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'self',
      to: 'r2',
      asset: COIN,
      atoms: '0',
      decimals: 11,
      fee: '5',
      spent: spentOf(0),
    })
  })

  it('notes a filled order with the fee it declares, never more than the ML it spends', () => {
    const fill = {
      input: {
        input_type: 'AccountCommand',
        command: 'FillOrder',
        order_id: 'tordr1x',
      },
    }
    const fillOf = (fee) =>
      noteOf(
        {
          inputs: [fill, utxoInput(0, coin(100))],
          outputs: [transfer('c1', coin(30))],
          fee,
        },
        OWN,
        DECIMALS,
      )

    expect(fillOf({ atoms: '10' })).toMatchObject({
      kind: 'swap',
      to: 'tordr1x',
      atoms: '60',
      fee: '10',
    })
    expect(fillOf({ atoms: '100' })).toMatchObject({ atoms: '0', fee: '100' })
    expect(fillOf({ atoms: '1000' })).toMatchObject({ fee: '100' })
    expect(fillOf({ atoms: '0.5' })).toMatchObject({ atoms: '70', fee: '0' })
    expect(fillOf(undefined)).toMatchObject({ fee: '0' })
  })

  it('notes no fee where the ML in does not cover what goes out', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(10))],
          outputs: [transfer('tmt1payee', coin(20))],
        },
        OWN,
        DECIMALS,
      ),
    ).toMatchObject({ atoms: '10', fee: '0' })
  })

  it('notes a command alone as costing nothing', () => {
    expect(
      noteOf(
        {
          inputs: [
            {
              input: {
                input_type: 'AccountCommand',
                command: 'MintTokens',
                token_id: 'tkn',
                amount: { atoms: '5' },
              },
            },
          ],
          outputs: [transfer('r1', token(5))],
        },
        OWN,
        DECIMALS,
      ),
    ).toEqual({
      kind: 'token-minted',
      to: 'tkn',
      asset: COIN,
      atoms: '0',
      decimals: 11,
      fee: '0',
      spent: [],
    })
  })

  it('knows the wallet by its change addresses as well', () => {
    expect(
      noteOf(
        {
          inputs: [utxoInput(0, coin(100), 'c1')],
          outputs: [transfer('c1', coin(95))],
        },
        { receiving: [], change: ['c1'] },
        DECIMALS,
      ),
    ).toMatchObject({ kind: 'self', to: 'c1', atoms: '0', fee: '5' })
  })
})

describe('notePending', () => {
  it('notes the transaction for the account and network, as of now', () => {
    jest.spyOn(Date, 'now').mockReturnValue(4242)
    notePending({
      accountId: 'acc',
      network: 'mainnet',
      txid: 'tx9',
      transaction: {
        inputs: [utxoInput(0, coin(100))],
        outputs: [transfer('tmt1payee', coin(90))],
      },
      ownAddresses: OWN,
      tokenDecimalsById: DECIMALS,
    })

    expect(stored()).toEqual([
      {
        accountId: 'acc',
        network: 'mainnet',
        txid: 'tx9',
        at: 4242,
        kind: 'sent',
        to: 'tmt1payee',
        asset: COIN,
        atoms: '90',
        decimals: 11,
        fee: '10',
        spent: [{ source_id: 'src', index: 0 }],
      },
    ])
  })

  it('notes an account known by its number under that number', () => {
    notePending({
      accountId: 1,
      network: 'testnet',
      txid: 'tx9',
      transaction: { inputs: [], outputs: [] },
      ownAddresses: OWN,
      tokenDecimalsById: DECIMALS,
      now: 7,
    })

    expect(stored()).toEqual([expect.objectContaining({ accountId: '1' })])
    expect(readPending(1, 'testnet', 7)).toHaveLength(1)
  })

  it('says so, and goes on, when it cannot note it', () => {
    const failure = new Error('quota')
    jest.spyOn(LocalStorageService, 'setItem').mockImplementation(() => {
      throw failure
    })
    jest.spyOn(console, 'error').mockImplementation(() => {})

    expect(() =>
      notePending({
        accountId: 'acc',
        network: 'testnet',
        txid: 'tx9',
        transaction: { inputs: [], outputs: [] },
        ownAddresses: OWN,
        tokenDecimalsById: DECIMALS,
        now: 1,
      }),
    ).not.toThrow()
    expect(console.error).toHaveBeenCalledWith(
      'Failed to note the transaction on its way:',
      failure,
    )
  })
})

describe('leavingOf', () => {
  it('adds up what leaves the wallet with the fees, leaving out what comes in', () => {
    const leaving = leavingOf([
      note(),
      note({
        txid: 'tx2',
        asset: 'tkn',
        atoms: '3',
        decimals: 2,
        fee: '5',
        more: [{ asset: COIN, atoms: '7', decimals: 11 }],
      }),
      note({ txid: 'tx3', kind: 'withdrawn', atoms: '900', fee: '9' }),
      note({ txid: 'tx4', kind: 'received', atoms: '900', fee: '9' }),
    ])

    expect([...leaving]).toEqual([
      [COIN, 532n],
      ['tkn', 3n],
    ])
  })

  it('is nothing while nothing waits', () => {
    expect(leavingOf([]).size).toBe(0)
  })
})

describe('lessAtoms', () => {
  it('takes away, down to nothing', () => {
    expect(lessAtoms(100n, 30n)).toBe(70n)
    expect(lessAtoms(100n, 100n)).toBe(0n)
    expect(lessAtoms(100n, 130n)).toBe(0n)
    expect(lessAtoms(100n)).toBe(100n)
  })
})

describe('lessUnits', () => {
  it('takes atoms away from an amount counted in its places, down to nothing', () => {
    const units = new Decimal('1.5')
    expect(lessUnits(units, undefined, 2)).toBe(units)
    expect(lessUnits(units, 25n, 2).toString()).toBe('1.25')
    expect(lessUnits(units, 150n, 2).toString()).toBe('0')
    expect(lessUnits(units, 151n, 2).toString()).toBe('0')
    expect(lessUnits(units, 1n, 0).toString()).toBe('0.5')
  })
})

describe('unspentBy', () => {
  it('keeps the coins no waiting transaction spends', () => {
    const unspent = unspentBy([
      note({ spent: [{ source_id: 'a', index: 0 }] }),
      note({ spent: [{ source_id: 'b', index: 1 }] }),
    ])
    const coins = [
      { outpoint: { source_id: 'a', index: 0 } },
      { outpoint: { source_id: 'a', index: 1 } },
      { outpoint: { source_id: 'b', index: 0 } },
      { outpoint: { source_id: 'b', index: 1 } },
    ]

    expect(coins.filter(unspent)).toEqual([coins[1], coins[2]])
  })
})

describe('pendingRows', () => {
  it('lists what waits, newest first, as the history reads', () => {
    const rows = pendingRows([
      note(),
      note({
        txid: 'tx2',
        at: 3000,
        kind: 'received',
        to: null,
        asset: 'tkn',
        atoms: '150',
        decimals: 2,
        fee: '0',
      }),
    ])

    expect(rows).toEqual([
      {
        direction: 'in',
        kind: 'received',
        counterparty: null,
        destAddress: null,
        value: '1.5',
        token_id: 'tkn',
        confirmations: 0,
        date: '',
        at: 3000,
        txid: 'tx2',
        fee: '0',
        isConfirmed: false,
        type: 'Unconfirmed',
      },
      {
        direction: 'out',
        kind: 'sent',
        counterparty: 'tmt1payee',
        destAddress: 'tmt1payee',
        value: '0.000000005',
        token_id: undefined,
        confirmations: 0,
        date: '',
        at: 1000,
        txid: 'tx1',
        fee: '0.0000000002',
        isConfirmed: false,
        type: 'Unconfirmed',
      },
    ])
  })

  it('leaves the notes it lists as they were', () => {
    const notes = [note(), note({ txid: 'tx2', at: 3000 })]
    pendingRows(notes)
    expect(notes.map(({ txid }) => txid)).toEqual(['tx1', 'tx2'])
  })
})

describe('pendingDelegations', () => {
  it('lists each delegation being made, by its pool', () => {
    expect(
      pendingDelegations([
        note(),
        note({ txid: 'tx2', kind: 'delegation-created', to: 'tpool1x' }),
      ]),
    ).toEqual([
      {
        type: 'Unconfirmed',
        poolId: 'tpool1x',
        txid: 'tx2',
      },
    ])
  })
})

describe('what waits', () => {
  const notes = [
    note({ kind: 'withdrawn', to: 'tdelg1x' }),
    note({ txid: 'tx2', kind: 'delegation-created', to: 'tpool1x' }),
    note({ txid: 'tx3', kind: 'delegated', to: 'tdelg1y' }),
  ]

  it('knows a withdrawal from a delegation is on its way', () => {
    expect(withdrawalWaiting(notes, 'tdelg1x')).toBe(true)
    expect(withdrawalWaiting(notes, 'tdelg1y')).toBe(false)
    expect(withdrawalWaiting(notes, 'tpool1x')).toBe(false)
    expect(WITHDRAWAL_WAITING).toBe(
      'A withdrawal from this delegation is still on its way: wait for its block',
    )
  })

  it('knows a delegation to a pool is on its way', () => {
    expect(delegationWaiting(notes, 'tpool1x')).toBe(true)
    expect(delegationWaiting(notes, 'tdelg1x')).toBe(false)
    expect(delegationWaiting(notes, 'tpool1y')).toBe(false)
    expect(DELEGATION_WAITING).toBe(
      'Your delegation to this pool is still confirming',
    )
  })
})
