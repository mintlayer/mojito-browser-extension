import { transactionDetail } from './TransactionDetail'

const DATE = new Date(2026, 8, 12, 14, 32).getTime() / 1000
const tickerOf = (asset) => (asset.token_id ? 'TKN' : 'ML')

const ml = (tx, extra = {}) =>
  transactionDetail({
    tx,
    chain: 'Mintlayer',
    symbol: 'ML',
    places: 11,
    price: 2,
    isTestnet: false,
    tickerOf,
    ...extra,
  })

test('describes a confirmed payment sent from this wallet', () => {
  expect(
    ml({
      txid: 'tx1',
      kind: 'sent',
      direction: 'out',
      value: 11,
      fee: '0.25',
      counterparty: 'mtc1payee',
      date: DATE,
      isConfirmed: true,
      confirmations: 1234,
    }),
  ).toEqual({
    txid: 'tx1',
    title: 'Sent',
    status: 'confirmed',
    amount: '-11 ML',
    swappedFor: null,
    fiat: '≈ $22.00',
    counterparty: { label: 'To', value: 'mtc1payee' },
    network: 'Mintlayer',
    fee: '0.25 ML',
    date: '12 Sep 2026, 14:32',
    confirmations: '1,234',
    note: 'This transaction is final and recorded on-chain.',
  })
})

test('describes a pending receipt with no fee of its own', () => {
  expect(
    ml(
      {
        txid: 'tx2',
        direction: 'in',
        value: 3,
        fee: '0.25',
        destAddress: 'mtc1payer',
        isConfirmed: false,
      },
      { isTestnet: true },
    ),
  ).toMatchObject({
    title: 'Received',
    status: 'pending',
    amount: '+3 ML',
    fiat: null,
    counterparty: { label: 'From', value: 'mtc1payer' },
    network: 'Mintlayer Testnet',
    fee: null,
    date: '—',
    confirmations: '0 of 1',
    note: 'Waiting for the first block confirmation. This usually takes about two minutes.',
  })
})

test('dates a pending transaction by when it went out', () => {
  expect(
    ml({
      txid: 'tx3',
      kind: 'sent',
      direction: 'out',
      value: '1.5',
      fee: '0.2',
      date: '',
      at: DATE * 1000,
      isConfirmed: false,
    }),
  ).toMatchObject({
    status: 'pending',
    amount: '-1.5 ML',
    fee: '0.2 ML',
    date: '12 Sep 2026, 14:32',
    confirmations: '0 of 1',
  })
})

test('shows both legs of a swap and no money for them', () => {
  expect(
    ml({
      txid: 'tx3',
      kind: 'swap',
      direction: 'out',
      value: {
        from: { Coin: 'Coin', amount: '1.5' },
        to: { token_id: 'tkn', amount: '250' },
      },
      counterparty: 'ord',
      isConfirmed: true,
      date: DATE,
    }),
  ).toMatchObject({
    title: 'Swapped',
    amount: '-1.5 ML',
    swappedFor: '+250 TKN',
    fiat: null,
    counterparty: { label: 'Order', value: 'ord' },
  })
})

test('reads half a swap, or no value at all, as no swap', () => {
  expect(
    ml({ kind: 'swap', direction: 'out', value: { from: { amount: '1' } } }),
  ).toMatchObject({ amount: '0 ML', swappedFor: null })
  expect(
    ml({ kind: 'swap', direction: 'out', value: { to: { amount: '1' } } }),
  ).toMatchObject({ amount: '0 ML', swappedFor: null })
  expect(ml({ kind: 'sent', direction: 'out', value: null })).toMatchObject({
    amount: '0 ML',
    swappedFor: null,
  })
})

test('prices a transfer to oneself by its fee', () => {
  expect(
    ml({ kind: 'self', direction: 'out', value: 0, fee: '0.5', date: DATE }),
  ).toMatchObject({
    title: 'Sent to yourself',
    amount: '-0.5 ML',
    fiat: '≈ $1.00',
    fee: '0.5 ML',
    counterparty: null,
  })
  expect(
    ml(
      { kind: 'self', direction: 'out', value: 0, fee: '0.5', date: DATE },
      { symbol: 'TKN' },
    ),
  ).toMatchObject({ amount: '0 TKN', fiat: null })
  expect(ml({ kind: 'self', direction: 'out', value: 0 })).toMatchObject({
    amount: '0 ML',
    fiat: null,
    fee: null,
  })
})

test('leaves money out of a token, a free movement and an unquoted coin', () => {
  expect(
    ml({ kind: 'sent', direction: 'out', value: 5 }, { symbol: 'TKN' }).fiat,
  ).toBeNull()
  expect(
    ml({ kind: 'token-issued', direction: 'out', value: 0 }).fiat,
  ).toBeNull()
  expect(
    ml({ kind: 'sent', direction: 'out', value: 5 }, { price: undefined }).fiat,
  ).toBeNull()
  expect(ml({ kind: 'sent', direction: 'out' }).amount).toBe('0 ML')
})

test('counts the fee of a withdrawal and of nothing it did not pay', () => {
  expect(
    ml({ kind: 'withdrawn', direction: 'in', value: 4, fee: '0.1' }).fee,
  ).toBe('0.1 ML')
  expect(
    ml({ kind: 'sent', direction: 'out', value: 4, fee: '0' }).fee,
  ).toBeNull()
  expect(ml({ kind: 'sent', direction: 'out', value: 4 }).fee).toBeNull()
})

test('says nothing of confirmations it does not know', () => {
  expect(
    ml({ kind: 'sent', date: DATE, isConfirmed: true }).confirmations,
  ).toBe('—')
})

describe('a Bitcoin transaction', () => {
  const btc = (tx, extra = {}) =>
    transactionDetail({
      tx,
      chain: 'Bitcoin',
      symbol: 'BTC',
      places: 8,
      price: 60000,
      isTestnet: false,
      tipHeight: 900010,
      tickerOf,
      ...extra,
    })

  test('counts confirmations from the tip and its own block', () => {
    expect(
      btc({
        txid: 'b1',
        kind: 'sent',
        direction: 'out',
        value: 0.001,
        fee: 0.00001234,
        counterparty: 'bc1payee',
        date: DATE,
        blockHeight: 900000,
      }),
    ).toMatchObject({
      status: 'confirmed',
      amount: '-0.001 BTC',
      fiat: '≈ $60.00',
      fee: '0.00001234 BTC',
      network: 'Bitcoin',
      confirmations: '11',
    })
  })

  test('is pending without a block and waits about ten minutes', () => {
    expect(
      btc(
        { kind: 'received', direction: 'in', value: 0.5 },
        { isTestnet: true },
      ),
    ).toMatchObject({
      status: 'pending',
      network: 'Bitcoin Testnet',
      confirmations: '0 of 1',
      note: 'Waiting for the first block confirmation. This usually takes about ten minutes.',
    })
  })

  test('cannot count confirmations without the tip or the block', () => {
    expect(
      btc({ kind: 'sent', date: DATE, blockHeight: 900000 }, { tipHeight: 0 })
        .confirmations,
    ).toBe('—')
    expect(btc({ kind: 'sent', date: DATE }).confirmations).toBe('—')
  })
})
