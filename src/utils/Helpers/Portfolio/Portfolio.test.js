import {
  splitFiat,
  formatFiat,
  formatPercent,
  formatChange,
  formatQuantity,
  formatExactDigits,
  formatPrice,
  formatRoughWait,
  formatFullDate,
  formatCount,
  formatDay,
  formatWorth,
  toneOfChange,
  holdingName,
  allocationOf,
} from './Portfolio'

test('splits a fiat figure where the design changes size', () => {
  expect(splitFiat(17789.54)).toEqual({ whole: '$17,789', fraction: '.54' })
  expect(splitFiat(0)).toEqual({ whole: '$0', fraction: '.00' })
  expect(splitFiat(1234567.5)).toEqual({
    whole: '$1,234,567',
    fraction: '.50',
  })
})

test('prints a negative change the way the mobile chip does', () => {
  expect(formatFiat(-0.22)).toBe('$-0.22')
  expect(formatChange(-3.57, -0.22)).toBe('-3.57% · $-0.22')
  expect(formatChange(2.43, 1250)).toBe('+2.43% · $1,250.00')
})

test('signs a percent and keeps two places', () => {
  expect(formatPercent(0)).toBe('+0.00%')
  expect(formatPercent(-1.244)).toBe('-1.24%')
  expect(formatPercent(0.006)).toBe('+0.01%')
  expect(formatPercent(-0.006)).toBe('-0.01%')
})

test('does not sign a change too small to show', () => {
  expect(formatPercent(-0.001)).toBe('+0.00%')
  expect(formatPercent(-0)).toBe('+0.00%')
  expect(formatFiat(-0.001)).toBe('$0.00')
  expect(splitFiat(-0.004)).toEqual({ whole: '$0', fraction: '.00' })
  expect(formatChange(-0.001, -0.001)).toBe('+0.00% · $0.00')
})

test('prints a holding to the given places with separators', () => {
  expect(formatQuantity(2154.37741, 4, 'ML')).toBe('2,154.3774 ML')
  expect(formatQuantity(49.6598, 4, 'OHFORF')).toBe('49.6598 OHFORF')
  expect(formatQuantity(3, 0, 'TKN')).toBe('3 TKN')
  expect(formatQuantity(undefined, 2, 'ML')).toBe('0.00 ML')
  expect(formatQuantity(null, 0, 'ML')).toBe('0 ML')
  expect(formatQuantity(0, 4, 'ML')).toBe('0.0000 ML')
})

test('cuts a holding at the places instead of rounding it up', () => {
  expect(formatQuantity(0.99996, 4, 'BTC')).toBe('0.9999 BTC')
  expect(formatQuantity(1.99999, 0, 'TKN')).toBe('1 TKN')
  expect(formatQuantity(1.13, 4, 'BTC')).toBe('1.1300 BTC')
  expect(formatQuantity(0.29, 2, 'BTC')).toBe('0.29 BTC')
  expect(formatQuantity(1234567.00012345678, 4, 'ML')).toBe('1,234,567.0001 ML')
  expect(formatQuantity(0.00000000001, 11, 'ML')).toBe('0.00000000001 ML')
  expect(formatQuantity(1.5, 13, 'ML')).toBe('1.5000000000000 ML')
  expect(formatQuantity(-0.56789, 4, 'ML')).toBe('-0.5678 ML')
})

test('tells a dust holding apart from an empty one', () => {
  expect(formatQuantity(0.00004, 4, 'BTC')).toBe('<0.0001 BTC')
  expect(formatQuantity(0.00000001, 2, 'BTC')).toBe('<0.01 BTC')
  expect(formatQuantity(0.5, 0, 'TKN')).toBe('<1 TKN')
  expect(formatQuantity(0.0001, 4, 'BTC')).toBe('0.0001 BTC')
  expect(formatQuantity(-0.00004, 4, 'BTC')).toBe('-0.0000 BTC')
})

test('shows a dash for a worth nobody quotes', () => {
  expect(formatWorth(null)).toBe('—')
  expect(formatWorth(undefined)).toBe('—')
  expect(formatWorth(5.82)).toBe('$5.82')
})

test('tells up, down and flat apart', () => {
  expect(toneOfChange(1)).toBe('up')
  expect(toneOfChange(-1)).toBe('down')
  expect(toneOfChange(0)).toBe('flat')
  expect(toneOfChange(0.006)).toBe('up')
  expect(toneOfChange(-0.006)).toBe('down')
  expect(toneOfChange(-0.001)).toBe('flat')
  expect(toneOfChange(0.004)).toBe('flat')
})

test('names a testnet holding', () => {
  expect(holdingName('Mintlayer', true)).toBe('Mintlayer (Testnet)')
  expect(holdingName('Mintlayer', false)).toBe('Mintlayer')
})

test('prints a holding to its last atom without padding', () => {
  expect(formatExactDigits(162.596, 11)).toBe('162.596')
  expect(formatExactDigits(1250.00012, 11)).toBe('1,250.00012')
  expect(formatExactDigits(0.00296584, 8)).toBe('0.00296584')
  expect(formatExactDigits(0.000000001, 8)).toBe('0')
  expect(formatExactDigits(10, 2)).toBe('10')
  expect(formatExactDigits(1000, 0)).toBe('1,000')
  expect(formatExactDigits(2.5, 0)).toBe('2')
  expect(formatExactDigits(undefined, 8)).toBe('0')
  expect(formatExactDigits('123456.12345678901', 11)).toBe(
    '123,456.12345678901',
  )
  expect(formatExactDigits('99999999.99999999999', 11)).toBe(
    '99,999,999.99999999999',
  )
  expect(formatExactDigits('not a number', 8)).toBe('0')
})

test('prints a price to cents, or to four figures under a dollar', () => {
  expect(formatPrice(59803.3)).toBe('$59,803.30')
  expect(formatPrice(1.5)).toBe('$1.50')
  expect(formatPrice(1)).toBe('$1.00')
  expect(formatPrice(0)).toBe('$0.00')
  expect(formatPrice(-2)).toBe('$-2.00')
  expect(formatPrice(0.0027)).toBe('$0.0027')
  expect(formatPrice(0.00271234)).toBe('$0.002712')
  expect(formatPrice(0.5)).toBe('$0.50')
  expect(formatPrice(0.12345)).toBe('$0.1235')
  expect(formatPrice(0.99999)).toBe('$1.00')
  expect(formatPrice(0.0000012346)).toBe('$0.000001235')
})

test('says roughly how long until something', () => {
  expect(formatRoughWait(-5)).toBe('~1 min')
  expect(formatRoughWait(0.2)).toBe('~1 min')
  expect(formatRoughWait(40)).toBe('~40 min')
  expect(formatRoughWait(59.4)).toBe('~59 min')
  expect(formatRoughWait(60)).toBe('~1 h')
  expect(formatRoughWait(36 * 60)).toBe('~36 h')
  expect(formatRoughWait(48 * 60 - 1)).toBe('~48 h')
  expect(formatRoughWait(48 * 60)).toBe('~2 days')
  expect(formatRoughWait(10 * 24 * 60)).toBe('~10 days')
})

test('dates a moment in full, in the local zone', () => {
  expect(formatFullDate(new Date(2026, 8, 12, 14, 32).getTime())).toBe(
    '12 Sep 2026, 14:32',
  )
  expect(formatFullDate(new Date(2025, 0, 3, 4, 5).getTime())).toBe(
    '3 Jan 2025, 04:05',
  )
  expect(formatFullDate(new Date(2025, 11, 31, 23, 59).getTime())).toBe(
    '31 Dec 2025, 23:59',
  )
})

test('counts with separators', () => {
  expect(formatCount(42456)).toBe('42,456')
  expect(formatCount(7)).toBe('7')
})

test('names a day by its date and month', () => {
  expect(formatDay(new Date(2026, 3, 4, 23, 59).getTime())).toBe('4 Apr')
  expect(formatDay(new Date(2025, 11, 31).getTime())).toBe('31 Dec')
})

describe('allocationOf', () => {
  const asset = (symbol, amount, price) => ({
    id: symbol,
    symbol,
    amount,
    price,
  })

  test('splits the priced holdings by worth, largest first', () => {
    expect(
      allocationOf([asset('ML', 300, 0.5), asset('BTC', 0.01, 45000)]),
    ).toEqual([
      { id: 'BTC', label: 'BTC', share: 0.75, percent: '75%' },
      { id: 'ML', label: 'ML', share: 0.25, percent: '25%' },
    ])
  })

  test('leaves out holdings with no worth', () => {
    expect(
      allocationOf([
        asset('ML', 10, 1),
        asset('BTC', 1, undefined),
        asset('USDT', undefined, 1),
        asset('XYZ', 0, 2),
      ]),
    ).toEqual([{ id: 'ML', label: 'ML', share: 1, percent: '100%' }])
  })

  test('is empty when nothing has a price', () => {
    expect(allocationOf([asset('ML', 10, undefined)])).toEqual([])
    expect(allocationOf([])).toEqual([])
  })

  test('keeps four slices and folds the smallest into Other', () => {
    const slices = allocationOf([
      asset('A', 1, 40),
      asset('B', 1, 30),
      asset('C', 1, 20),
      asset('D', 1, 6),
      asset('E', 1, 4),
    ])

    expect(slices.map(({ label, percent }) => [label, percent])).toEqual([
      ['A', '40%'],
      ['B', '30%'],
      ['C', '20%'],
      ['Other', '10%'],
    ])
    expect(slices[3].id).toBe('other')
  })

  test('shows four holdings as they are', () => {
    expect(
      allocationOf([
        asset('A', 1, 40),
        asset('B', 1, 30),
        asset('C', 1, 20),
        asset('D', 1, 10),
      ]).map(({ label }) => label),
    ).toEqual(['A', 'B', 'C', 'D'])
  })

  test('marks a sliver under one percent', () => {
    const [, sliver] = allocationOf([asset('A', 1, 995), asset('B', 1, 5)])

    expect(sliver.percent).toBe('<1%')
    expect(allocationOf([asset('A', 1, 99), asset('B', 1, 1)])[1].percent).toBe(
      '1%',
    )
  })
})
