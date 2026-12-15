import {
  calculateBalanceFromUtxoList,
  convertSatoshiToBtc,
  getParsedTransactions,
  parseFeesEstimates,
  convertBtcToSatoshi,
  getBtcAddressString,
  calculateBalances,
  getStats,
  getTokenFiatTotal,
  combineTotalBalances,
} from './BTC'
import Decimal from 'decimal.js'

import { localStorageMock } from 'src/tests/mock/localStorage/localStorage'
import { LocalStorageService } from '@Storage'

import { fees, rawTransactions, utxos } from '@TestData'

Object.defineProperty(window, 'localStorage', { value: localStorageMock })
const mockId = 'networkType'
const mockValue = 'testnet'
LocalStorageService.setItem(mockId, mockValue)

test('Parse Fees Estimates', () => {
  const estimates = parseFeesEstimates(fees)
  expect(estimates.LOW).toBeLessThan(estimates.MEDIUM)
  expect(estimates.MEDIUM).toBeLessThan(estimates.HIGH)
})

test('Extracts an address string from both stored BTC address shapes', () => {
  const newStoreEntry = { bc1qnew: { pubkey: { 1: 2 } } }
  const oldStoreEntry = 'bc1qold'

  expect(getBtcAddressString(newStoreEntry)).toBe('bc1qnew')
  expect(getBtcAddressString(oldStoreEntry)).toBe('bc1qold')
  expect(getBtcAddressString(undefined)).toBeUndefined()
  expect(getBtcAddressString(null)).toBeUndefined()
})

test('Calculate Balance From Utxo List', () => {
  const balance = 2075724
  const satoshiAmount = calculateBalanceFromUtxoList(utxos)
  expect(satoshiAmount).toBe(balance)
})

test('Satoshi to BTC', () => {
  const satoshi1 = 100_000_000
  const balance1 = 1
  const satoshi2 = 1_000_000_000
  const balance2 = 10
  const satoshi3 = 1_000
  const balance3 = 0.00001

  const resultBalance1 = convertSatoshiToBtc(satoshi1)
  const resultBalance2 = convertSatoshiToBtc(satoshi2)
  const resultBalance3 = convertSatoshiToBtc(satoshi3)

  expect(resultBalance1).toBe(balance1)
  expect(resultBalance2).toBe(balance2)
  expect(resultBalance3).toBe(balance3)
})

test('BTC to Satoshi', () => {
  const BTC1 = 0.00001
  const BTC2 = 0.00002
  const BTC3 = 0.00003
  const BTC4 = 0.00004
  const BTC5 = 0.00005
  const BTC6 = 0.00006
  const BTC7 = 0.00007
  const BTC8 = 0.00008
  const BTC9 = 0.00009
  const BTC10 = 1

  const satoshi1 = 1000
  const satoshi2 = 2000
  const satoshi3 = 3000
  const satoshi4 = 4000
  const satoshi5 = 5000
  const satoshi6 = 6000
  const satoshi7 = 7000
  const satoshi8 = 8000
  const satoshi9 = 9000
  const satoshi10 = 100000000

  const resultBalance1 = convertBtcToSatoshi(BTC1)
  const resultBalance2 = convertBtcToSatoshi(BTC2)
  const resultBalance3 = convertBtcToSatoshi(BTC3)
  const resultBalance4 = convertBtcToSatoshi(BTC4)
  const resultBalance5 = convertBtcToSatoshi(BTC5)
  const resultBalance6 = convertBtcToSatoshi(BTC6)
  const resultBalance7 = convertBtcToSatoshi(BTC7)
  const resultBalance8 = convertBtcToSatoshi(BTC8)
  const resultBalance9 = convertBtcToSatoshi(BTC9)
  const resultBalance10 = convertBtcToSatoshi(BTC10)

  expect(resultBalance1).toBe(satoshi1)
  expect(resultBalance2).toBe(satoshi2)
  expect(resultBalance3).toBe(satoshi3)
  expect(resultBalance4).toBe(satoshi4)
  expect(resultBalance5).toBe(satoshi5)
  expect(resultBalance6).toBe(satoshi6)
  expect(resultBalance7).toBe(satoshi7)
  expect(resultBalance8).toBe(satoshi8)
  expect(resultBalance9).toBe(satoshi9)
  expect(resultBalance10).toBe(satoshi10)

  expect(resultBalance1).not.toBe(0.00001 * 100000000)
  expect(resultBalance2).not.toBe(0.00002 * 100000000)
  expect(resultBalance7).not.toBe(0.00007 * 100000000)
})

test('Transactions parse', async () => {
  const address = '2MyEpfT2SxQjVRipzTEzxSRPyerpoENmAom'
  const randomIndex = Math.floor(Math.random() * (rawTransactions.length - 1))

  const parsedTransactions = getParsedTransactions(rawTransactions, address)

  const inTransactionsAmount = parsedTransactions.reduce(
    (acc, item) => (item.direction === 'in' ? acc + 1 : acc),
    0,
  )

  expect(parsedTransactions.length).toBe(parsedTransactions.length)
  expect(inTransactionsAmount).toBe(24)

  expect(typeof parsedTransactions[randomIndex].txid).toBe('string')
  expect(typeof parsedTransactions[randomIndex].direction).toBe('string')
  expect(typeof parsedTransactions[randomIndex].value).toBe('number')
  expect(parsedTransactions[randomIndex].from.length).toBeGreaterThan(0)
  expect(parsedTransactions[randomIndex].to.length).toBeGreaterThan(0)
})

describe('kinds of Bitcoin transactions', () => {
  const ME = 'bc1me'
  const ME_TOO = 'bc1change'
  const spend = (address, value = 10000) => ({
    prevout: { scriptpubkey_address: address, value },
  })
  const output = (address, value = 1000) => ({
    scriptpubkey_address: address,
    value,
  })
  const parse = (vin, vout) =>
    getParsedTransactions([{ txid: 't', vin, vout }], [ME, ME_TOO])[0]

  test('a receipt names who paid it', () => {
    expect(parse([spend('bc1payer')], [output(ME)])).toMatchObject({
      kind: 'received',
      counterparty: 'bc1payer',
    })
    expect(parse([{}], [output(ME)])).toMatchObject({
      kind: 'received',
      counterparty: null,
    })
    expect(parse([], [output(ME)])).toMatchObject({
      kind: 'received',
      counterparty: null,
    })
  })

  test('a payment names who it went to, not the change', () => {
    expect(
      parse([spend(ME)], [output(ME_TOO), output('bc1payee')]),
    ).toMatchObject({ kind: 'sent', counterparty: 'bc1payee' })
  })

  test('a payment to no address names nobody', () => {
    expect(parse([spend(ME)], [{ value: 0 }])).toMatchObject({
      kind: 'sent',
      counterparty: null,
    })
  })

  test('coins kept in the wallet went to itself', () => {
    expect(parse([spend(ME)], [output(ME_TOO), output(ME)])).toMatchObject({
      kind: 'self',
      counterparty: ME_TOO,
    })
    expect(parse([spend(ME)], [])).toMatchObject({
      kind: 'self',
      counterparty: null,
    })
  })
})

describe('calculateBalances / getStats null-semantics', () => {
  const cryptosWithRates = (btcRate, mlRate) => [
    {
      name: 'Bitcoin',
      symbol: 'BTC',
      balance: 1,
      exchangeRate: btcRate,
    },
    {
      name: 'Mintlayer',
      symbol: 'ML',
      balance: 100,
      exchangeRate: mlRate,
    },
  ]

  it('treats missing rates as "no data" instead of exploding the 24h change', () => {
    const { proportionDiffs, balanceDiffs } = calculateBalances(
      cryptosWithRates(50000, 0.05),
      {},
    )

    expect(proportionDiffs.total).toBeNull()
    expect(balanceDiffs.total).toBeNull()

    const stats = getStats(proportionDiffs, balanceDiffs, 'mainnet')
    expect(stats.find((s) => s.name === '24h percent').value).toBe(0)
    expect(stats.find((s) => s.name === '24h fiat').value).toBe(0)
  })

  it('renders neutral stats for an empty wallet with valid rates (no -100%)', () => {
    const { proportionDiffs } = calculateBalances(
      cryptosWithRates(50000, 0.05).map((c) => ({ ...c, balance: 0 })),
      { btc: 49000, ml: 0.049 },
    )
    const stats = getStats(proportionDiffs, { total: 0 }, 'mainnet')

    expect(stats.find((s) => s.name === '24h percent').value).toBe(0)
  })

  it('computes real 24h changes when rates exist and balances are non-zero', () => {
    const { proportionDiffs, balanceDiffs } = calculateBalances(
      cryptosWithRates(50000, 0.05),
      { btc: 49000, ml: 0.049 },
    )

    expect(proportionDiffs.total).not.toBeNull()
    expect(proportionDiffs.total).toBeGreaterThan(1)
    expect(balanceDiffs.total).toBeGreaterThan(0)
  })
})

describe('token fiat totals (combineTotalBalances)', () => {
  // Realistic mainnet-shaped coin balances: BTC + ML priced by a
  // current-only feed. Token fiat value is folded in separately via
  // combineTotalBalances, so every expected value below is computed from
  // these two sources only.
  const buildBalancesResult = () =>
    calculateBalances(
      [
        {
          name: 'Bitcoin',
          symbol: 'BTC',
          balance: 0.0005, // × 1000 => 0.5 USD
          exchangeRate: 1000,
        },
        {
          name: 'Mintlayer',
          symbol: 'ML',
          balance: 628.79, // × 0.005 => ~3.14395 USD
          exchangeRate: 0.005,
        },
      ],
      { btc: 990, ml: 0.0048 },
    )

  it('getTokenFiatTotal returns a plain number, never a Decimal or string — regression for the DecimalError concat crash', () => {
    const tokenBalances = {
      tok1: {
        token_info: { token_ticker: { string: 'mlUSDT' } },
        balance: '3.1393262969443981',
      },
    }
    const resolvePrice = (ticker) =>
      ticker === 'mlUSDT' ? 0.39406397015 : undefined

    const result = getTokenFiatTotal(tokenBalances, resolvePrice)

    expect(typeof result).toBe('number')
    expect(result instanceof Decimal).toBe(false)
    expect(result).toBeCloseTo(3.1393262969443981 * 0.39406397015, 10)
  })

  it('getTokenFiatTotal sums multiple tokens and skips unpriced ones', () => {
    const tokenBalances = {
      usdt: {
        token_info: { token_ticker: { string: 'mlUSDT' } },
        balance: '100',
      },
      usdc: {
        token_info: { token_ticker: { string: 'mlUSDC' } },
        balance: '50',
      },
      unpriced: {
        token_info: { token_ticker: { string: 'mlUSDS' } },
        balance: '999',
      },
    }
    const resolvePrice = (ticker) =>
      ticker === 'mlUSDT' ? 1 : ticker === 'mlUSDC' ? 0.999 : undefined

    const result = getTokenFiatTotal(tokenBalances, resolvePrice)

    expect(result).toBeCloseTo(new Decimal(100).plus(50 * 0.999).toNumber(), 2)
  })

  it('getTokenFiatTotal handles null/undefined tokenBalances', () => {
    const resolvePrice = () => 1

    expect(getTokenFiatTotal(null, resolvePrice)).toBe(0)
    expect(getTokenFiatTotal(undefined, resolvePrice)).toBe(0)
  })

  it('combineTotalBalances adds token value to the total numerically (regression: must never concatenate strings)', () => {
    const balancesResult = buildBalancesResult()
    const tokenFiatTotal = 0.39406397015

    const { totalBalance } = combineTotalBalances(
      balancesResult,
      tokenFiatTotal,
    )

    expect(typeof totalBalance).toBe('number')
    expect(Number.isFinite(totalBalance)).toBe(true)
    expect(totalBalance).toBeCloseTo(
      balancesResult.currentBalances.total + tokenFiatTotal,
      10,
    )
    // Pre-fix, currentBalances.total was a Decimal-reduce string, so
    // total + tokenFiatTotal concatenated ('3.139…' + '0.394…' became
    // '3.139…0.394…') and new Decimal(that) threw [DecimalError].
    // A double-dot string is the exact fingerprint of that crash.
    expect(String(totalBalance)).not.toMatch(/\d\.\d+\.\d/)
  })

  it('combineTotalBalances: tokens contribute zero to the 24h fiat diff', () => {
    const balancesResult = buildBalancesResult()
    const diffBefore = balancesResult.balanceDiffs.total

    combineTotalBalances(balancesResult, 0.39406397015)
    expect(balancesResult.balanceDiffs.total).toBe(diffBefore)

    // A second combine with a different token value must leave the
    // original result untouched too (immutability + zero-contribution).
    const withDifferentTokens = combineTotalBalances(balancesResult, 1234.56)
    expect(balancesResult.balanceDiffs.total).toBe(diffBefore)
    expect(withDifferentTokens.combinedProportionDiffs).not.toBe(
      balancesResult.proportionDiffs,
    )
  })

  it('combineTotalBalances adjusts the 24h percent base', () => {
    const balancesResult = buildBalancesResult()
    const tokenFiatTotal = 0.39406397015

    const { combinedProportionDiffs } = combineTotalBalances(
      balancesResult,
      tokenFiatTotal,
    )

    const expected = new Decimal(
      balancesResult.currentBalances.total + tokenFiatTotal,
    )
      .div(new Decimal(balancesResult.yesterdayBalances.total + tokenFiatTotal))
      .toNumber()

    expect(combinedProportionDiffs.total).toBeCloseTo(expected, 10)
  })

  it('combineTotalBalances keeps null proportionDiffs (missing coin rates) untouched', () => {
    const result = combineTotalBalances(
      {
        currentBalances: { total: 5 },
        yesterdayBalances: {},
        proportionDiffs: { btc: null, ml: null, total: null },
      },
      1,
    )

    expect(result.combinedProportionDiffs.total).toBeNull()
    expect(result.totalBalance).toBe(6)
  })
})
