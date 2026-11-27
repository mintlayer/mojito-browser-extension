import {
  splitFiat,
  formatFiat,
  formatPercent,
  formatChange,
  formatQuantity,
  formatWorth,
  toneOfChange,
  holdingName,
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
