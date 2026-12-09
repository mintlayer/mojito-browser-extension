import {
  SEND_STEPS,
  SMALLEST_ML,
  checkAmount,
  checkRecipient,
  cleanAmount,
  coinUtxosOf,
  feeRatesOf,
  feeText,
  fiatEquivalent,
  maxAmount,
  recentRecipients,
  sentMessage,
  sentOf,
  shortenAddress,
  tokenAmount,
} from './Send'

const ADDRESS = 'tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf'

test('counts three steps', () => {
  expect(SEND_STEPS).toBe(3)
})

test('shortens an address to what tells it apart', () => {
  expect(shortenAddress(ADDRESS)).toBe('tmt1q8k…u0cf')
  expect(shortenAddress('tmt1q8kuuc9d')).toBe('tmt1q8kuuc9d')
  expect(shortenAddress('tmt1q8kuuc9dx')).toBe('tmt1q8k…c9dx')
})

describe('checkRecipient', () => {
  const isValid = (value) => value === ADDRESS

  test('says nothing of an empty address', () => {
    expect(checkRecipient('  ', isValid, 'Mintlayer')).toEqual({
      valid: false,
      message: null,
    })
  })

  test('takes a valid address, spaces and all', () => {
    expect(checkRecipient(` ${ADDRESS} `, isValid, 'Mintlayer')).toEqual({
      valid: true,
      message: null,
    })
  })

  test('names the chain an invalid address is not on', () => {
    expect(checkRecipient('bc1nope', isValid, 'Bitcoin')).toEqual({
      valid: false,
      message: "This doesn't look like a Bitcoin address",
    })
  })
})

test('keeps an amount to digits, one point and the places allowed', () => {
  expect(cleanAmount('12.345678', 4)).toBe('12.3456')
  expect(cleanAmount('1,5', 8)).toBe('1.5')
  expect(cleanAmount('1.2.3', 8)).toBe('1.23')
  expect(cleanAmount('abc7x', 8)).toBe('7')
  expect(cleanAmount('007', 8)).toBe('7')
  expect(cleanAmount('1005.05', 8)).toBe('1005.05')
  expect(cleanAmount('0', 8)).toBe('0')
  expect(cleanAmount('.5', 8)).toBe('0.5')
  expect(cleanAmount('00.5', 8)).toBe('0.5')
  expect(cleanAmount('5.', 8)).toBe('5.')
  expect(cleanAmount('', 8)).toBe('')
  expect(cleanAmount('3.99', 0)).toBe('3')
})

test('reads what is typed in tokens or in dollars', () => {
  expect(tokenAmount('2.5', 'token', 4).toFixed()).toBe('2.5')
  expect(tokenAmount('10', 'fiat', 4).toFixed()).toBe('2.5')
  expect(tokenAmount('10', 'fiat', 0).toFixed()).toBe('0')
  expect(tokenAmount('', 'token', 4).toFixed()).toBe('0')
  expect(tokenAmount('nope', 'token', 4).toFixed()).toBe('0')
})

describe('checkAmount', () => {
  const coin = {
    balance: 10,
    fee: 0.5,
    feeBalance: 10,
    symbol: 'ML',
    feeSymbol: 'ML',
    feeFromBalance: true,
  }
  const token = {
    balance: 100,
    fee: 0.5,
    feeBalance: 1,
    symbol: 'ML',
    feeSymbol: 'ML',
    feeFromBalance: false,
  }

  test('says nothing until there is an amount', () => {
    expect(checkAmount({ ...coin, amount: '' })).toEqual({
      valid: false,
      message: null,
    })
    expect(checkAmount({ ...coin, amount: '0' })).toEqual({
      valid: false,
      message: null,
    })
  })

  test('takes a coin amount that leaves room for its fee', () => {
    expect(checkAmount({ ...coin, amount: '9.5' })).toEqual({
      valid: true,
      message: null,
    })
    expect(checkAmount({ ...coin, amount: '9.6' })).toEqual({
      valid: false,
      message: 'Not enough ML for amount + fee',
    })
  })

  test('checks a token and its fee against their own balances', () => {
    expect(checkAmount({ ...token, amount: '100' })).toEqual({
      valid: true,
      message: null,
    })
    expect(checkAmount({ ...token, amount: '100.1' })).toEqual({
      valid: false,
      message: 'Not enough ML for this payment',
    })
    expect(checkAmount({ ...token, amount: '1', feeBalance: 0.4 })).toEqual({
      valid: false,
      message: 'Not enough ML to pay the network fee',
    })
    expect(checkAmount({ ...token, amount: '1', feeBalance: 0.5 })).toEqual({
      valid: true,
      message: null,
    })
  })
})

test('sends the most there is, less the fee where it comes off', () => {
  expect(
    maxAmount({ balance: 10, fee: 0.25, decimals: 11, feeIncluded: true }),
  ).toBe('9.75')
  expect(
    maxAmount({ balance: 10, fee: 0.25, decimals: 11, feeIncluded: false }),
  ).toBe('10')
  expect(
    maxAmount({ balance: 1.123456789, fee: 0, decimals: 2, feeIncluded: true }),
  ).toBe('1.12')
  expect(
    maxAmount({ balance: 0.1, fee: 0.25, decimals: 8, feeIncluded: true }),
  ).toBe('0')
  expect(
    maxAmount({ balance: 0.25, fee: 0.25, decimals: 8, feeIncluded: true }),
  ).toBe('0')
})

test('says what an amount comes to, where there is a price', () => {
  expect(fiatEquivalent('2', 1.5)).toBe('≈ $3.00')
  expect(fiatEquivalent('2', 0)).toBeNull()
})

describe('recentRecipients', () => {
  const sent = (counterparty, value, date, extra = {}) => ({
    kind: 'sent',
    counterparty,
    value,
    date,
    ...extra,
  })

  test('lists the addresses paid, newest first, once each', () => {
    const date = new Date(2026, 3, 4).getTime() / 1000
    const recents = recentRecipients(
      [
        sent('a1', 1.1, date),
        { kind: 'received', counterparty: 'a2', value: 3, date },
        sent('a1', 9, date),
        sent('a3', 2, undefined, { token_id: 'tkn' }),
        sent(null, 5, date),
      ],
      (tx) => (tx.token_id ? 'TKN' : 'ML'),
    )

    expect(recents).toEqual([
      { address: 'a1', name: 'Sent 1.1 ML · 4 Apr' },
      { address: 'a3', name: 'Sent 2 TKN' },
    ])
  })

  test('keeps to the limit', () => {
    const txs = ['a', 'b', 'c'].map((address) => sent(address, 1, 1))
    expect(recentRecipients(txs, () => 'ML', 2)).toHaveLength(2)
    expect(
      recentRecipients(
        Array.from({ length: 7 }, (_, at) => sent(`a${at}`, 1, 1)),
        () => 'ML',
      ),
    ).toHaveLength(5)
  })

  test('reads an older entry by its type and direction', () => {
    expect(
      recentRecipients(
        [{ direction: 'out', counterparty: 'a1', value: 1, date: 1 }],
        () => 'BTC',
      )[0].address,
    ).toBe('a1')
  })
})

test('says where the money went', () => {
  expect(sentMessage('1.5', 'ML', ADDRESS)).toBe(
    '1.5 ML is on its way to tmt1q8k…u0cf.',
  )
})

describe('feeRatesOf', () => {
  test('rounds every rate up to a whole sat/vB', () => {
    expect(feeRatesOf({ LOW: 1.01, MEDIUM: 2.008, HIGH: 3 }, false)).toEqual({
      LOW: 2,
      MEDIUM: 3,
      HIGH: 3,
    })
  })

  test('has no rates on mainnet when the network gave none or bad ones', () => {
    expect(feeRatesOf({}, false)).toBeNull()
    expect(feeRatesOf(undefined, false)).toBeNull()
    expect(feeRatesOf({ LOW: 1, MEDIUM: 0, HIGH: 2 }, false)).toBeNull()
    expect(feeRatesOf({ LOW: 1, MEDIUM: 'x', HIGH: 2 }, false)).toBeNull()
  })

  test('pays the least that relays on testnet where it was given none', () => {
    expect(feeRatesOf({}, true)).toEqual({ LOW: 1, MEDIUM: 1, HIGH: 1 })
    expect(feeRatesOf({ LOW: 4.5 }, true)).toEqual({
      LOW: 5,
      MEDIUM: 1,
      HIGH: 1,
    })
  })
})

describe('sentOf', () => {
  const OWN = { receiving: ['tmt1own'], change: ['tmt1change'] }
  const DECIMALS = new Map([['tkn', 2]])
  const transfer = (destination, value) => ({
    type: 'Transfer',
    destination,
    value,
  })
  const coin = (atoms) => ({ type: 'Coin', amount: { atoms, decimal: '?' } })
  const token = (tokenId, atoms) => ({
    type: 'TokenV1',
    token_id: tokenId,
    amount: { atoms, decimal: '?' },
  })
  const sent = (...outputs) => sentOf({ outputs }, OWN, DECIMALS)

  test('reads the coins paid to someone else from the signed atoms', () => {
    expect(
      sent(
        transfer(ADDRESS, coin('150000000000')),
        transfer('tmt1change', coin('42')),
      ),
    ).toStrictEqual({ amount: '1.5', tokenId: null, address: ADDRESS })
  })

  test('scales a token by its own decimals', () => {
    expect(sent(transfer(ADDRESS, token('tkn', '1234')))).toStrictEqual({
      amount: '12.34',
      tokenId: 'tkn',
      address: ADDRESS,
    })
  })

  test('says nothing of a transfer to the wallet itself', () => {
    expect(sent(transfer('tmt1own', coin('100')))).toBeNull()
  })

  test('says nothing when more than one payment goes out', () => {
    expect(
      sent(transfer(ADDRESS, coin('1')), transfer('tmt1other', coin('2'))),
    ).toBeNull()
  })

  test('says nothing of a payment that names no address', () => {
    expect(
      sent({ type: 'DelegateStaking', delegation_id: 'd', amount: {} }),
    ).toBeNull()
  })

  test('says nothing of an amount it cannot scale or read', () => {
    expect(sent(transfer(ADDRESS, token('unknown', '1')))).toBeNull()
    expect(sent(transfer(ADDRESS, coin('1.5')))).toBeNull()
    expect(sent(transfer(ADDRESS, {}))).toBeNull()
    expect(sent({ type: 'Transfer', destination: ADDRESS })).toBeNull()
  })

  test('says nothing without outputs to read', () => {
    expect(sentOf(undefined, OWN, DECIMALS)).toBeNull()
    expect(sentOf({ outputs: 'all' }, OWN, DECIMALS)).toBeNull()
  })
})

describe('feeText', () => {
  test('says it is working the fee out', () => {
    expect(feeText({ loading: true, fee: '0.2', symbol: 'ML' })).toBe(
      'calculating…',
    )
  })

  test('gives the fee it has, with any word after it', () => {
    expect(feeText({ loading: false, fee: '0.2', symbol: 'ML' })).toBe(
      '≈ 0.2 ML',
    )
    expect(
      feeText({
        loading: false,
        fee: '0.00001',
        symbol: 'BTC',
        suffix: ' · 5 sat/vB',
      }),
    ).toBe('≈ 0.00001 BTC · 5 sat/vB')
  })

  test('draws a dash without a fee', () => {
    expect(feeText({ loading: false, fee: null, symbol: 'ML' })).toBe('—')
  })
})

test('takes the coins out of a mix of outputs', () => {
  const coin = { utxo: { value: { type: 'Coin' } } }
  const token = { utxo: { value: { type: 'TokenV1' } } }
  const unreadable = {}
  const valueless = { utxo: {} }

  expect(coinUtxosOf([coin, token, unreadable, valueless, coin])).toStrictEqual(
    [coin, coin],
  )
})

test('knows the smallest amount of ML', () => {
  expect(SMALLEST_ML).toBe(1e-11)
})
