import { useContext } from 'react'
import { render, screen, waitFor } from '@testing-library/react'

import { ExchangeRates, PriceFeed } from '@APIs'

import { AccountContext } from '../AccountProvider/AccountProvider'
import {
  ExchangeRatesContext,
  ExchangeRatesProvider,
} from './ExchangeRatesProvider'

jest.mock('@APIs', () => ({
  ExchangeRates: {
    getRate: jest.fn(),
    getOneDayAgoRate: jest.fn(),
  },
  PriceFeed: { getPrices: jest.fn() },
}))

const answer = (values) => (crypto, fiat) =>
  Promise.resolve(JSON.stringify({ [`${crypto}-${fiat}`]: values[crypto] }))

const Rates = () => {
  const { exchangeRate, yesterdayExchangeRate } =
    useContext(ExchangeRatesContext)
  return (
    <pre data-testid="rates">
      {JSON.stringify({ exchangeRate, yesterdayExchangeRate })}
    </pre>
  )
}

const shown = () => JSON.parse(screen.getByTestId('rates').textContent)

const renderRates = () =>
  render(
    <AccountContext.Provider value={{ accountID: 'acc' }}>
      <ExchangeRatesProvider>
        <Rates />
      </ExchangeRatesProvider>
    </AccountContext.Provider>,
  )

beforeEach(() => {
  ExchangeRates.getRate.mockImplementation(answer({ btc: 60000, ml: 0.03 }))
  ExchangeRates.getOneDayAgoRate.mockImplementation(
    answer({ btc: 50000, ml: 0.02 }),
  )
  PriceFeed.getPrices.mockResolvedValue({})
})

afterEach(() => {
  jest.clearAllMocks()
})

test('reads today’s and yesterday’s rates', async () => {
  renderRates()

  await waitFor(() =>
    expect(shown().exchangeRate).toEqual({ 'btc-usd': 60000, 'ml-usd': 0.03 }),
  )
  expect(shown().yesterdayExchangeRate).toEqual({
    'btc-usd': 50000,
    'ml-usd': 0.02,
  })
  expect(ExchangeRates.getRate).toHaveBeenCalledWith('btc', 'usd')
  expect(ExchangeRates.getOneDayAgoRate).toHaveBeenCalledWith('ml', 'usd')
})
