import {
  counterpartyLabel,
  directionOf,
  isStaking,
  kindName,
  kindOf,
  movementTitle,
  readKind,
} from './TransactionKind'

const MINE = ['mine1', 'mine2']

const utxo = (destination) => ({
  input: { input_type: 'UTXO' },
  utxo: { destination },
})
const account = (input) => ({ input })
const out = (type, extra = {}) => ({ type, ...extra })
const coin = { type: 'Coin', amount: { decimal: '1' } }

const read = (inputs, outputs, direction = 'out') =>
  readKind({ inputs, outputs }, MINE, direction)

describe('readKind', () => {
  test('a filled order is a swap with the order', () => {
    expect(
      read(
        [
          utxo('mine1'),
          account({
            input_type: 'AccountCommand',
            command: 'FillOrder',
            order_id: 'ord',
          }),
        ],
        [out('Transfer', { destination: 'mine1', value: coin })],
      ),
    ).toEqual({ kind: 'swap', counterparty: 'ord' })
    expect(read([account({ command: 'FillOrder' })], [], 'in')).toEqual({
      kind: 'swap',
      counterparty: null,
    })
  })

  test('a concluded order closes it', () => {
    expect(
      read([account({ command: 'ConcludeOrder', order_id: 'ord' })], []),
    ).toEqual({ kind: 'order-concluded', counterparty: 'ord' })
    expect(read([account({ command: 'ConcludeOrder' })], [])).toEqual({
      kind: 'order-concluded',
      counterparty: null,
    })
  })

  test('a spend from a delegation is a withdrawal', () => {
    const withdrawal = {
      input_type: 'Account',
      account_type: 'DelegationBalance',
      delegation_id: 'del',
    }
    expect(read([account(withdrawal)], [], 'in')).toEqual({
      kind: 'withdrawn',
      counterparty: 'del',
    })
    expect(
      read([account({ ...withdrawal, delegation_id: undefined })], [], 'in'),
    ).toEqual({ kind: 'withdrawn', counterparty: null })
    expect(
      read(
        [
          account({
            input_type: 'AccountCommand',
            account_type: 'DelegationBalance',
          }),
        ],
        [],
        'in',
      ).kind,
    ).toBe('received')
    expect(
      read(
        [account({ input_type: 'Account', account_type: 'Other' })],
        [],
        'in',
      ).kind,
    ).toBe('received')
  })

  test.each([
    ['MintTokens', 'token-minted'],
    ['UnmintTokens', 'token-unminted'],
    ['FreezeToken', 'token-updated'],
  ])('a %s command reads as %s', (command, kind) => {
    expect(
      read([utxo('mine1'), account({ command, token_id: 'tkn' })], []),
    ).toEqual({ kind, counterparty: 'tkn' })
  })

  test('a command without a token is not a token command', () => {
    expect(read([utxo('mine1'), account({ command: 'Other' })], []).kind).toBe(
      'self',
    )
    expect(read([utxo('mine1'), account({ token_id: 'tkn' })], []).kind).toBe(
      'self',
    )
  })

  test('what comes in is received from whoever spent first', () => {
    expect(
      read([{ input: {} }, utxo('payer'), utxo('second')], [], 'in'),
    ).toEqual({ kind: 'received', counterparty: 'payer' })
    expect(read([undefined, null], [], 'in')).toEqual({
      kind: 'received',
      counterparty: null,
    })
  })

  test('what it creates names what it was', () => {
    expect(read([utxo('mine1')], [out('CreateOrder')])).toEqual({
      kind: 'order-created',
      counterparty: null,
    })
    expect(
      read([utxo('mine1')], [out('CreateStakePool', { pool_id: 'pool' })]),
    ).toEqual({ kind: 'pool-created', counterparty: 'pool' })
    expect(read([utxo('mine1')], [out('CreateStakePool')])).toEqual({
      kind: 'pool-created',
      counterparty: null,
    })
    expect(
      read([utxo('mine1')], [out('DelegateStaking', { delegation_id: 'del' })]),
    ).toEqual({ kind: 'delegated', counterparty: 'del' })
    expect(
      read([utxo('mine1')], [out('DelegateStaking')]).counterparty,
    ).toBeNull()
    expect(
      read([utxo('mine1')], [out('CreateDelegationId', { pool_id: 'pool' })]),
    ).toEqual({ kind: 'delegation-created', counterparty: 'pool' })
    expect(
      read([utxo('mine1')], [out('CreateDelegationId')]).counterparty,
    ).toBeNull()
    expect(read([utxo('mine1')], [out('IssueFungibleToken')]).kind).toBe(
      'token-issued',
    )
    expect(read([utxo('mine1')], [out('IssueNft')]).kind).toBe('token-issued')
  })

  test('a payment to someone else is sent to them', () => {
    expect(
      read(
        [utxo('mine1')],
        [
          out('Transfer', { destination: 'mine2', value: coin }),
          out('Transfer', { destination: null, value: coin }),
          out('DataDeposit', { destination: 'other' }),
          out('Transfer', { destination: 'payee', value: coin }),
        ],
      ),
    ).toEqual({ kind: 'sent', counterparty: 'payee' })
  })

  test('a burn with nobody paid is burned', () => {
    expect(
      read(
        [utxo('mine1')],
        [
          out('Burn', { value: coin }),
          out('Transfer', { destination: 'mine1', value: coin }),
        ],
      ),
    ).toEqual({ kind: 'burned', counterparty: null })
  })

  test('plain transfers back to the wallet are to itself', () => {
    expect(
      read(
        [utxo('mine1')],
        [
          out('LockThenTransfer', { destination: 'mine2', value: coin }),
          out('Transfer', { destination: 'mine1', value: coin }),
        ],
      ),
    ).toEqual({ kind: 'self', counterparty: 'mine2' })
    expect(read([utxo('mine1')], [])).toEqual({
      kind: 'self',
      counterparty: null,
    })
  })

  test('anything else the wallet did is a transaction', () => {
    expect(
      read(
        [utxo('mine1')],
        [
          out('DataDeposit'),
          out('Transfer', { destination: 'mine1', value: coin }),
        ],
      ),
    ).toEqual({ kind: 'other', counterparty: null })
    expect(
      read(
        [utxo('mine1')],
        [out('Htlc', { destination: 'mine1', value: coin })],
      ).kind,
    ).toBe('other')
    expect(read([utxo('mine1')], [undefined]).kind).toBe('other')
  })

  test('never takes an output with no address for one of its own', () => {
    expect(
      readKind(
        {
          inputs: [utxo('mine1')],
          outputs: [out('Transfer', { value: coin })],
        },
        [undefined, 'mine1'],
        'out',
      ).kind,
    ).toBe('other')
  })

  test('copes with a transaction that lists no inputs or outputs', () => {
    expect(readKind({}, MINE, 'in')).toEqual({
      kind: 'received',
      counterparty: null,
    })
    expect(readKind({}, MINE, 'out')).toEqual({
      kind: 'self',
      counterparty: null,
    })
  })
})

describe('kindOf', () => {
  test('takes the kind the parser read', () => {
    expect(kindOf({ kind: 'burned', direction: 'in' })).toBe('burned')
  })

  test('falls back to the direction', () => {
    expect(kindOf({ kind: 'nonsense', direction: 'in' })).toBe('received')
    expect(kindOf({ direction: 'out' })).toBe('sent')
    expect(kindOf(undefined)).toBe('sent')
  })
})

test('names every kind as the mobile wallet does', () => {
  expect(kindName('self')).toBe('Sent to yourself')
  expect(kindName('order-concluded')).toBe('Order closed')
  expect(kindName('token-unminted')).toBe('Tokens unminted')
  expect(kindName('constructor')).toBe('Transaction')
  expect(movementTitle('sent', 'ML')).toBe('Sent ML')
  expect(movementTitle('received', 'BTC')).toBe('Received BTC')
  expect(movementTitle('delegated', 'ML')).toBe('Delegated ML')
  expect(movementTitle('withdrawn', 'ML')).toBe('Withdrawn ML')
  expect(movementTitle('burned', 'TKN')).toBe('Burned TKN')
  expect(movementTitle('swap', 'ML')).toBe('Swapped')
  expect(movementTitle('token-issued', 'ML')).toBe('Token issued')
})

test('labels the other side by what was done to it', () => {
  expect(counterpartyLabel('sent')).toBe('To')
  expect(counterpartyLabel('received')).toBe('From')
  expect(counterpartyLabel('swap')).toBe('Order')
  expect(counterpartyLabel('delegated')).toBe('Delegation')
  expect(counterpartyLabel('pool-created')).toBe('Pool')
  expect(counterpartyLabel('token-minted')).toBe('Token')
  expect(counterpartyLabel('constructor')).toBe('To')
})

test('knows the staking kinds and what comes in', () => {
  expect(
    ['delegated', 'delegation-created', 'pool-created', 'withdrawn'].every(
      isStaking,
    ),
  ).toBe(true)
  expect(isStaking('sent')).toBe(false)
  expect(directionOf('received')).toBe('in')
  expect(directionOf('withdrawn')).toBe('in')
  expect(directionOf('order-concluded')).toBe('in')
  expect(directionOf('sent')).toBe('out')
  expect(directionOf('self')).toBe('out')
})
