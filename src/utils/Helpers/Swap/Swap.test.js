import Decimal from 'decimal.js'

import {
  COIN,
  ORDERS_PAGE,
  SWAP_STEPS,
  cardId,
  chooseOrder,
  fits,
  formatAmount,
  formatRate,
  inputPlaces,
  keyOf,
  largestTake,
  looksLikeTokenId,
  matchesQuery,
  maxAmount,
  nameOf,
  noTokensNote,
  openOrders,
  ordersCaption,
  ordersOfPair,
  pairOf,
  percentLeft,
  rateLine,
  rateNote,
  readOrder,
  receiveOf,
  shortId,
  smallestFill,
  sortOrders,
  swapError,
  tokenCaption,
  tokenSections,
  tooSmallNote,
  tooSmallToast,
  unlistedName,
} from './Swap'

const TOKEN_ID =
  'tmltk1qtm8jt02s66q27allg9wf4t4g4nq6lrn05y0zvqv200t6saynedsj7mwvj'
const MAINNET_ID =
  'mmltk1qtm8jt02s66q27allg9wf4t4g4nq6lrn05y0zvqv200t6saynedsafd3dq'
const OTHER_ID =
  'tmltk1p8a467ar04xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
const ML = { type: 'Coin' }
const TKN = { type: 'Token', token_id: TOKEN_ID }
const OTHER = { type: 'Token', token_id: OTHER_ID }

const quantity = (decimal, decimals) => ({
  decimal: String(decimal),
  atoms: new Decimal(decimal).times(new Decimal(10).pow(decimals)).toFixed(0),
})

const order = ({
  id,
  ask = ML,
  give = TKN,
  asked,
  given,
  askLeft = asked,
  giveLeft = given,
  askDecimals = 11,
  giveDecimals = 8,
}) => ({
  order_id: id,
  ask_currency: ask,
  give_currency: give,
  initially_asked: quantity(asked, askDecimals),
  initially_given: quantity(given, giveDecimals),
  ask_balance: quantity(askLeft, askDecimals),
  give_balance: quantity(giveLeft, giveDecimals),
  nonce: 0,
  conclude_destination: 'tmt1owner',
})

const view = (spec) => readOrder(order(spec))
const amount = (value) => new Decimal(value)

test('keeps the mobile wallet’s constants', () => {
  expect(COIN).toBe('ML')
  expect(SWAP_STEPS).toBe(2)
  expect(ORDERS_PAGE).toBe(20)
})

describe('keys and names', () => {
  test('keys the coin by its symbol and a token by its id', () => {
    expect(keyOf(ML)).toBe('ML')
    expect(keyOf(TKN)).toBe(TOKEN_ID)
    expect(keyOf({ type: 'Token' })).toBeNull()
    expect(keyOf(undefined)).toBeNull()
  })

  test('names the pair the same way in both directions', () => {
    expect(pairOf('ML', TOKEN_ID, 'TML')).toBe(`TML_${TOKEN_ID}`)
    expect(pairOf(TOKEN_ID, 'ML', 'TML')).toBe(`TML_${TOKEN_ID}`)
    expect(pairOf(TOKEN_ID, 'ML', 'ML')).toBe(`ML_${TOKEN_ID}`)
    expect(pairOf(TOKEN_ID, OTHER_ID, 'TML')).toBe(`${OTHER_ID}_${TOKEN_ID}`)
    expect(pairOf(OTHER_ID, TOKEN_ID, 'TML')).toBe(`${OTHER_ID}_${TOKEN_ID}`)
  })

  test('names a token outside the list from its id', () => {
    expect(unlistedName(TOKEN_ID)).toBe('qtm8…mwvj')
    expect(nameOf({ symbol: 'MUSD', id: TOKEN_ID })).toBe('MUSD')
    expect(nameOf({ symbol: null, id: TOKEN_ID })).toBe('qtm8…mwvj')
    expect(nameOf({ symbol: '', id: TOKEN_ID })).toBe('qtm8…mwvj')
  })

  test('shortens ids for the sheet and for a card', () => {
    expect(shortId(TOKEN_ID)).toBe('tmltk1qtm8…7mwvj')
    expect(cardId('tordr1fzyp7qhh79jzcctyzzy2ljmp')).toBe('tordr1fzy…ljmp')
  })
})

describe('formatting', () => {
  test.each([
    [12345.678, '12,345'],
    [10000, '10,000'],
    [9999.99999, '9,999.99'],
    [508.129, '508.12'],
    [100, '100'],
    [99.99999, '99.9999'],
    [1.23456, '1.2345'],
    [1, '1'],
    [0.9999999, '0.999999'],
    [0.1234567, '0.123456'],
    [0, '0'],
  ])('shows %s as %s', (value, shown) => {
    expect(formatAmount(value)).toBe(shown)
  })

  test.each([
    [508.1399, '508.13'],
    [100, '100'],
    [99.123456, '99.1234'],
    [1, '1'],
    [0.5123456, '0.512345'],
    [0.01, '0.01'],
    [0.00999999999, '0.00999999'],
  ])('shows a rate of %s as %s', (value, shown) => {
    expect(formatRate(value)).toBe(shown)
  })

  test('takes at most eight places into the amount', () => {
    expect(inputPlaces(11)).toBe(8)
    expect(inputPlaces(8)).toBe(8)
    expect(inputPlaces(2)).toBe(2)
  })
})

describe('orders', () => {
  test('reads the rate from what the order was opened with', () => {
    const read = view({
      id: 'o1',
      asked: 4,
      given: 1000,
      askLeft: 1,
      giveLeft: 250,
    })

    expect(read.id).toBe('o1')
    expect(read.rate.toNumber()).toBe(250)
    expect(read.left).toBe(0.25)
    expect(read.gives.toNumber()).toBe(250)
    expect(read.takes.toNumber()).toBe(1)
    expect(read.order.order_id).toBe('o1')
  })

  test('keeps the orders that take what is paid and give what is wanted', () => {
    const list = [
      order({ id: 'match', asked: 1, given: 2 }),
      order({ id: 'reverse', ask: TKN, give: ML, asked: 1, given: 2 }),
      order({ id: 'other', give: OTHER, asked: 1, given: 2 }),
      order({ id: 'cross', ask: OTHER, give: TKN, asked: 1, given: 2 }),
    ]

    const views = list.map(readOrder)

    expect(ordersOfPair(views, 'ML', TOKEN_ID).map((read) => read.id)).toEqual([
      'match',
    ])
    expect(ordersOfPair(views, TOKEN_ID, 'ML').map((read) => read.id)).toEqual([
      'reverse',
    ])
  })

  test('drops the orders that have nothing left to give or take', () => {
    const list = [
      order({ id: 'open', asked: 1, given: 2, askLeft: 0.5, giveLeft: 1 }),
      order({ id: 'filled', asked: 1, given: 2, askLeft: 0, giveLeft: 0 }),
      order({ id: 'given', asked: 1, given: 2, askLeft: 0.5, giveLeft: 0 }),
      order({ id: 'taken', asked: 1, given: 2, askLeft: 0, giveLeft: 1 }),
      order({
        id: 'dust',
        asked: 1,
        given: 2,
        askLeft: 0.00000000001,
        giveLeft: 0.00000001,
      }),
    ]

    expect(openOrders(list).map((read) => read.id)).toEqual(['open', 'dust'])
    expect(openOrders(list)[0]).toEqual(readOrder(list[0]))
  })

  test('lets an order fill an amount it can take whole', () => {
    const read = view({ id: 'o', asked: 10, given: 1, askLeft: 5 })

    expect(fits(read, amount(0))).toBe(true)
    expect(fits(read, amount(4.99))).toBe(true)
    expect(fits(read, amount(5))).toBe(true)
    expect(fits(read, amount(5.00000000001))).toBe(false)
  })

  test('picks the best rate among the orders that can fill', () => {
    const low = view({ id: 'low', asked: 1, given: 2 })
    const high = view({ id: 'high', asked: 1, given: 3, askLeft: 0.5 })
    const tie = view({ id: 'tie', asked: 1, given: 2 })

    expect(chooseOrder([low, high], amount(0), null)).toEqual({
      best: high,
      chosen: high,
    })
    expect(chooseOrder([low, high], amount(0.8), null)).toEqual({
      best: low,
      chosen: low,
    })
    expect(chooseOrder([low, tie], amount(0), null).best).toBe(low)
  })

  test('keeps the order picked by hand while it can still fill', () => {
    const low = view({ id: 'low', asked: 1, given: 2 })
    const high = view({ id: 'high', asked: 1, given: 3, askLeft: 0.5 })

    expect(chooseOrder([low, high], amount(0.2), 'low')).toEqual({
      best: high,
      chosen: low,
    })
    expect(chooseOrder([low, high], amount(0), 'high').chosen).toBe(high)
    expect(chooseOrder([low, high], amount(0.8), 'high').chosen).toBe(low)
    expect(chooseOrder([low, high], amount(2), 'low')).toEqual({
      best: null,
      chosen: null,
    })
    expect(chooseOrder([], amount(0), null)).toEqual({
      best: null,
      chosen: null,
    })
  })

  test('sorts by rate or by size, those that fill first', () => {
    const cheap = view({ id: 'cheap', asked: 1, given: 1, giveLeft: 9 })
    const dear = view({
      id: 'dear',
      asked: 1,
      given: 3,
      askLeft: 0.1,
      giveLeft: 0.3,
    })
    const mid = view({ id: 'mid', asked: 1, given: 2, giveLeft: 1 })
    const list = [cheap, dear, mid]
    const ids = (sorted) => sorted.map((read) => read.id)

    expect(ids(sortOrders(list, amount(0), 'rate'))).toEqual([
      'dear',
      'mid',
      'cheap',
    ])
    expect(ids(sortOrders(list, amount(0), 'size'))).toEqual([
      'cheap',
      'mid',
      'dear',
    ])
    expect(ids(sortOrders(list, amount(0.5), 'rate'))).toEqual([
      'mid',
      'cheap',
      'dear',
    ])
    expect(ids(sortOrders([dear, cheap], amount(0.5), 'rate'))).toEqual([
      'cheap',
      'dear',
    ])
    expect(ids(list)).toEqual(['cheap', 'dear', 'mid'])
  })

  test('finds the most any one order takes', () => {
    expect(
      largestTake([
        view({ id: 'a', asked: 3, given: 1 }),
        view({ id: 'b', asked: 7, given: 1 }),
        view({ id: 'c', asked: 5, given: 1 }),
      ]).toNumber(),
    ).toBe(7)
    expect(largestTake([]).toNumber()).toBe(0)
  })

  test('counts what comes back the way the chain does, rounding down', () => {
    const read = view({ id: 'o', asked: 3, given: 1 })

    expect(receiveOf('1', read, 11, 8).toFixed()).toBe('0.33333333')
    expect(receiveOf('0.123456789012345', read, 11, 8).toFixed()).toBe(
      '0.04115226',
    )
    expect(receiveOf('', read, 11, 8).toFixed()).toBe('0')
  })

  test('never rounds what comes back up past the token decimals', () => {
    const read = readOrder({
      ...order({ id: 'o', asked: 1, given: 1000, giveDecimals: 18 }),
      initially_given: {
        decimal: '999.999999999999999995',
        atoms: '999999999999999999995',
      },
    })
    const receive = receiveOf('1', read, 11, 18)

    expect(receive.toFixed()).toBe('999.999999999999999995')
    expect(formatAmount(receive)).toBe('999.99')
  })

  test('works out the least an order can be filled with', () => {
    expect(smallestFill(view({ id: 'a', asked: 3, given: 1 }), 11)).toBe(
      '0.00000003',
    )
    expect(
      smallestFill(
        view({
          id: 'b',
          asked: 2,
          given: 1,
          askDecimals: 8,
        }),
        8,
      ),
    ).toBe('0.00000002')
  })

  test('shows how much of an order is left', () => {
    expect(percentLeft({ left: 0.236 })).toBe(24)
    expect(percentLeft({ left: 1 })).toBe(100)
    expect(percentLeft({ left: 0.004 })).toBe(0)
  })
})

describe('maxAmount', () => {
  const orders = [
    view({ id: 'a', asked: 5, given: 1 }),
    view({ id: 'b', asked: 2, given: 1 }),
  ]

  test('leaves the fee when the coin is paid and stays within an order', () => {
    expect(
      maxAmount({
        balance: 10,
        fee: 0.3,
        payIsCoin: true,
        views: orders,
        decimals: 11,
      }),
    ).toBe('5')
    expect(
      maxAmount({
        balance: 4,
        fee: 0.3,
        payIsCoin: true,
        views: orders,
        decimals: 11,
      }),
    ).toBe('3.7')
    expect(
      maxAmount({
        balance: 4,
        fee: 0.3,
        payIsCoin: true,
        views: [],
        decimals: 11,
      }),
    ).toBe('3.7')
  })

  test('keeps the whole token balance when the fee is paid in the coin', () => {
    expect(
      maxAmount({
        balance: 4,
        fee: 0.3,
        payIsCoin: false,
        views: orders,
        decimals: 8,
      }),
    ).toBe('4')
  })

  test('never goes below nothing and rounds down', () => {
    expect(
      maxAmount({
        balance: 0.1,
        fee: 0.3,
        payIsCoin: true,
        views: [],
        decimals: 11,
      }),
    ).toBe('0')
    expect(
      maxAmount({
        balance: 1.123456789,
        fee: 0,
        payIsCoin: false,
        views: [],
        decimals: 11,
      }),
    ).toBe('1.123456')
    expect(
      maxAmount({
        balance: 1.239,
        fee: 0,
        payIsCoin: false,
        views: [],
        decimals: 2,
      }),
    ).toBe('1.23')
  })
})

describe('swapError', () => {
  const orders = [view({ id: 'a', asked: 5, given: 1 })]
  const base = {
    balance: new Decimal(10),
    symbol: 'ML',
    views: orders,
    receive: new Decimal(1),
    least: '0.00000005',
    payIsCoin: true,
    fee: new Decimal(0.3),
  }

  test('says nothing while no amount is entered', () => {
    expect(swapError({ ...base, amount: amount(0) })).toBe('')
    expect(
      swapError({ ...base, balance: new Decimal(0.1), amount: amount(0) }),
    ).toBe('')
  })

  test('says first that the balance is short', () => {
    expect(swapError({ ...base, amount: amount(12) })).toBe(
      'Not enough ML — you have 10',
    )
    expect(
      swapError({ ...base, receive: new Decimal(0), amount: amount(12) }),
    ).toBe('Not enough ML — you have 10')
  })

  test('keeps the balance hidden when balances are hidden', () => {
    expect(swapError({ ...base, hidden: true, amount: amount(12) })).toBe(
      'Not enough ML — you have ••••••',
    )
  })

  test('says when the amount is too small to get anything back', () => {
    const nothing = { ...base, receive: new Decimal(0) }

    expect(swapError({ ...nothing, amount: amount(0.00000001) })).toBe(
      'Too small for this order — pay at least 0.00000005 ML',
    )
    expect(
      swapError({ ...nothing, least: null, amount: amount(0.00000001) }),
    ).toBe('')
    expect(swapError({ ...base, amount: amount(0.00000001) })).toBe('')
    expect(swapError({ ...nothing, amount: amount(6) })).toBe(
      'No single order takes 6 ML. Largest takes 5 ML.',
    )
  })

  test('says when no single order takes the amount', () => {
    expect(swapError({ ...base, amount: amount(6) })).toBe(
      'No single order takes 6 ML. Largest takes 5 ML.',
    )
    expect(swapError({ ...base, views: [], amount: amount(6) })).toBe('')
  })

  test('is happy when any one order takes the amount', () => {
    const mixed = [...orders, view({ id: 'b', asked: 1, given: 1 })]

    expect(swapError({ ...base, views: mixed, amount: amount(3) })).toBe('')
  })

  test('asks to leave the fee when the coin is paid', () => {
    const tight = { ...base, balance: new Decimal(5) }

    expect(swapError({ ...tight, amount: amount(4.8) })).toBe(
      'Leave 0.3 ML for the network fee',
    )
    expect(swapError({ ...tight, amount: amount(4.7) })).toBe('')
    expect(swapError({ ...tight, fee: null, amount: amount(4.8) })).toBe('')
    expect(swapError({ ...tight, symbol: 'TML', amount: amount(4.8) })).toBe(
      'Leave 0.3 TML for the network fee',
    )
    expect(
      swapError({
        ...tight,
        symbol: 'TKN',
        payIsCoin: false,
        amount: amount(4.8),
      }),
    ).toBe('')
  })
})

describe('captions', () => {
  const low = view({ id: 'low', asked: 1, given: 2 })
  const high = view({ id: 'high', asked: 1, given: 3, askLeft: 0.5 })

  test('sums up the orders of the pair', () => {
    expect(
      ordersCaption({ views: [], amount: amount(0), pay: 'ML', get: 'TKN' }),
    ).toBe('None for ML → TKN')
    expect(
      ordersCaption({
        views: [low, high],
        amount: amount(0),
        pay: 'ML',
        get: 'TKN',
      }),
    ).toBe('2 open · TKN for ML')
    expect(
      ordersCaption({
        views: [low, high],
        amount: amount(0.8),
        pay: 'ML',
        get: 'TKN',
      }),
    ).toBe('1 of 2 can fill 0.8 ML')
  })

  test('states the rate of the order in use', () => {
    expect(
      rateLine({ chosen: high, views: [low, high], pay: 'ML', get: 'TKN' }),
    ).toBe('1 ML = 3 TKN')
    expect(
      rateLine({ chosen: null, views: [low], pay: 'ML', get: 'TKN' }),
    ).toBe('—')
    expect(rateLine({ chosen: null, views: [], pay: 'ML', get: 'TKN' })).toBe(
      '',
    )
  })

  test('says whether the best order is in use', () => {
    expect(rateNote({ chosen: null, best: null })).toBe('')
    expect(rateNote({ chosen: high, best: high })).toBe('Best rate')
    expect(rateNote({ chosen: low, best: high })).toBe('Selected order')
  })

  test('says why an order cannot be used', () => {
    expect(tooSmallNote(high, amount(2), 'ML')).toBe(
      'Too small for 2 ML · max 0.5',
    )
    expect(tooSmallToast(amount(2), 'ML')).toBe(
      'This order is too small for 2 ML',
    )
  })
})

describe('tokens', () => {
  const coin = { key: 'ML', symbol: 'ML', id: null, decimals: 11, balance: 5 }
  const musd = { key: TOKEN_ID, symbol: 'MUSD', id: TOKEN_ID, balance: 0 }
  const unlisted = { key: OTHER_ID, symbol: null, id: OTHER_ID, balance: 2 }
  const tokens = [coin, musd, unlisted]

  test('finds the coin by its name', () => {
    expect(matchesQuery(coin, '')).toBe(true)
    expect(matchesQuery(coin, '  ')).toBe(true)
    expect(matchesQuery(coin, 'ml')).toBe(true)
    expect(matchesQuery(coin, 'Coin')).toBe(true)
    expect(matchesQuery(coin, ' MINTLAYER ')).toBe(true)
    expect(matchesQuery(coin, 'usd')).toBe(false)
    expect(matchesQuery({ ...coin, symbol: 'TML' }, 'tml')).toBe(true)
    expect(matchesQuery(coin, 'tml')).toBe(false)
  })

  test('finds a token by its symbol or any part of its id', () => {
    expect(matchesQuery(musd, 'usd')).toBe(true)
    expect(matchesQuery(musd, 'QTM8JT')).toBe(true)
    expect(matchesQuery(musd, 'wavgox')).toBe(false)
    expect(matchesQuery(unlisted, 'p8a467')).toBe(true)
    expect(matchesQuery(unlisted, 'usd')).toBe(false)
  })

  test('puts the tokens held first and leaves out empty groups', () => {
    expect(tokenSections(tokens, '')).toEqual([
      { title: 'In your wallet', tokens: [coin, unlisted] },
      { title: 'Mintlayer tokens', tokens: [musd] },
    ])
    expect(tokenSections(tokens, 'musd')).toEqual([
      { title: 'Mintlayer tokens', tokens: [musd] },
    ])
    expect(tokenSections(tokens, 'nothing')).toEqual([])
  })

  test('describes the coin and a token', () => {
    expect(tokenCaption(coin)).toBe('Coin · 11 decimals')
    expect(tokenCaption({ ...musd, decimals: 8 })).toBe(
      'tmltk1qtm8…7mwvj · 8 dec',
    )
  })

  test('tells a full token id of the network', () => {
    expect(looksLikeTokenId(TOKEN_ID, true)).toBe(true)
    expect(looksLikeTokenId(` ${TOKEN_ID} `, true)).toBe(true)
    expect(looksLikeTokenId(TOKEN_ID, false)).toBe(false)
    expect(looksLikeTokenId(MAINNET_ID, false)).toBe(true)
    expect(looksLikeTokenId(MAINNET_ID, true)).toBe(false)
    expect(looksLikeTokenId(TOKEN_ID.replace('t', 'm'), false)).toBe(false)
    expect(looksLikeTokenId(TOKEN_ID.replace('7mwvj', '7mwvq'), true)).toBe(
      false,
    )
    expect(looksLikeTokenId('tmltk1short', true)).toBe(false)
    expect(looksLikeTokenId(TOKEN_ID.toUpperCase(), true)).toBe(false)
    expect(looksLikeTokenId(`x${TOKEN_ID}`, true)).toBe(false)
  })

  test('explains an empty search', () => {
    expect(noTokensNote('tmltk1abc', true)).toBe(
      'This token ID is not on Mintlayer or has no orders.',
    )
    expect(noTokensNote('  tmltk1abc', true)).toBe(
      'This token ID is not on Mintlayer or has no orders.',
    )
    expect(noTokensNote(' wavgox', true)).toBe(
      'Search by symbol or paste a full token ID (tmltk1…).',
    )
    expect(noTokensNote('mmltk1abc', false)).toBe(
      'This token ID is not on Mintlayer or has no orders.',
    )
    expect(noTokensNote('tmltk1abc', false)).toBe(
      'Search by symbol or paste a full token ID (mmltk1…).',
    )
  })
})
