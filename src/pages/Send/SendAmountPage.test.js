import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import {
  AccountContext,
  BitcoinContext,
  MintlayerContext,
  SettingsContext,
} from '@Contexts'
import { Electrum, Mintlayer } from '@APIs'
import { BTCTransaction } from '@Cryptos'
import { Account } from '@Entities'

import SendAmountPage from './SendAmountPage'

const ML_ADDRESS = 'tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf'
const BTC_ADDRESS = 'tb1q5dh2dpel6vmarmpc678assqhzgjguga00ggc7y'
const mockState = {}

jest.mock('@Hooks', () => ({
  useFeeQuote: jest.requireActual('../../hooks/UseFeeQuote/useFeeQuote')
    .default,
  useBtcWalletInfo: () => ({ balance: '0.01', transactions: [] }),
  useExchangeRates: (coin) => ({ exchangeRate: mockState.rates[coin] }),
  useTokenPrices: () => ({ tokenPrices: {} }),
}))

jest.mock('@APIs', () => ({
  ...jest.requireActual('@APIs'),
  Electrum: { getFeesEstimates: jest.fn() },
  Mintlayer: { getTokenById: jest.fn() },
}))

jest.mock('@Cryptos', () => ({
  BTCTransaction: { calculateBtcTransactionFee: jest.fn() },
  BTC_ADDRESS_TYPE_ENUM: { NATIVE_SEGWIT: 'nativeSegwit' },
}))

jest.mock('@Entities', () => ({
  Account: { getAccount: jest.fn() },
}))

let location
const Where = () => {
  location = useLocation()
  return null
}

const built = (fee) => ({ JSONRepresentation: { fee: { decimal: fee } } })

const client = {
  buildTransaction: jest.fn(),
  signTransaction: jest.fn(),
}

const pageOf = ({ state, network = 'mainnet', mintlayer = {} } = {}) => (
  <AccountContext.Provider value={{ accountID: 'acc' }}>
    <SettingsContext.Provider value={{ networkType: network }}>
      <BitcoinContext.Provider value={{ btcUtxos: [{ value: 1 }] }}>
        <MintlayerContext.Provider
          value={{
            client,
            utxos: [{ utxo: 1 }],
            balance: 10,
            tokenBalances: {
              tkn: {
                balance: 100,
                token_info: {
                  token_ticker: { string: 'LAZY' },
                  number_of_decimals: 2,
                },
              },
            },
            ...mintlayer,
          }}
        >
          <MemoryRouter initialEntries={[{ pathname: '/send/amount', state }]}>
            <Routes>
              <Route
                path="/send/amount"
                element={<SendAmountPage />}
              />
              <Route
                path="*"
                element={<Where />}
              />
            </Routes>
          </MemoryRouter>
        </MintlayerContext.Provider>
      </BitcoinContext.Provider>
    </SettingsContext.Provider>
  </AccountContext.Provider>
)

const renderPage = (options) => render(pageOf(options))

const amountInput = () => screen.getByTestId('send-amount')
const review = () => screen.getByTestId('step-continue')
const type = (value) => fireEvent.change(amountInput(), { target: { value } })
const fee = () => screen.getByTestId('send-fee')
const error = () => screen.getByTestId('send-amount-error')

beforeEach(() => {
  jest.clearAllMocks()
  mockState.rates = { ml: 2, btc: 50000 }
  client.buildTransaction.mockResolvedValue(built('0.25'))
  client.signTransaction.mockResolvedValue(undefined)
  Electrum.getFeesEstimates.mockResolvedValue(
    JSON.stringify({ 1: 29.4, 4: 19.2, 25: 5 }),
  )
  BTCTransaction.calculateBtcTransactionFee.mockResolvedValue(1000)
  Account.getAccount.mockResolvedValue({ walletType: 'taproot' })
})

test('sends anyone who arrives without a recipient back to the first step', () => {
  renderPage()
  expect(location.pathname).toBe('/send')
})

test('goes back to the first step rather than send another asset than the one chosen', () => {
  renderPage({ state: { asset: 'gone', address: ML_ADDRESS } })

  expect(location.pathname).toBe('/send')
  expect(client.buildTransaction).not.toHaveBeenCalled()
})

describe('ML', () => {
  const state = { asset: 'Mintlayer', address: ML_ADDRESS }

  test('quotes the fee, then hands the transaction to signing', async () => {
    renderPage({ state })

    expect(screen.getByLabelText('Step 2 of 3')).toBeInTheDocument()
    expect(screen.getByTestId('send-amount-step')).toHaveClass('split')
    expect(screen.getByTestId('send-to')).toHaveTextContent('Totmt1q8k…u0cf')
    expect(fee()).toHaveTextContent('Network fee —')
    expect(review()).toBeDisabled()

    type('1.5')
    expect(fee()).toHaveTextContent('calculating…')
    await waitFor(() => expect(fee()).toHaveTextContent('≈ 0.25 ML'))
    expect(client.buildTransaction).toHaveBeenLastCalledWith({
      type: 'Transfer',
      params: { to: ML_ADDRESS, amount: 1.5 },
      opts: { withUTXO: [{ utxo: 1 }] },
    })
    expect(review()).toBeEnabled()

    await act(async () => {
      fireEvent.click(review())
    })
    expect(client.signTransaction).toHaveBeenCalledWith(built('0.25'))
  })

  test('never lets the SDK pick coins a transaction on its way already spends', async () => {
    renderPage({ state, mintlayer: { utxos: [] } })
    type('1')
    await waitFor(() =>
      expect(client.buildTransaction).toHaveBeenLastCalledWith({
        type: 'Transfer',
        params: { to: ML_ADDRESS, amount: 1 },
        opts: { withUTXO: [] },
      }),
    )
  })

  test('says when amount and fee come to more than there is', async () => {
    renderPage({ state })
    type('9.8')
    await waitFor(() =>
      expect(error()).toHaveTextContent('Not enough ML for amount + fee'),
    )
    expect(review()).toBeDisabled()
  })

  test('sends the most there is less what spending every coin costs', async () => {
    const coin = { outpoint: { index: 0 }, utxo: { value: { type: 'Coin' } } }
    const token = {
      outpoint: { index: 1 },
      utxo: { value: { type: 'TokenV1' } },
    }
    client.buildTransaction.mockImplementation(async ({ params }) =>
      built(params.amount === 0.00000000001 ? '0.4' : '0.25'),
    )
    renderPage({ state, mintlayer: { utxos: [coin, token] } })

    expect(screen.getByTestId('send-max')).toBeDisabled()
    await waitFor(() => expect(screen.getByTestId('send-max')).toBeEnabled())
    expect(client.buildTransaction).toHaveBeenCalledWith({
      type: 'Transfer',
      params: { to: ML_ADDRESS, amount: 0.00000000001 },
      opts: { withUTXO: [coin, token], forceSpendUtxo: [coin] },
    })

    fireEvent.click(screen.getByTestId('send-max'))
    expect(amountInput()).toHaveValue('9.6')
  })

  test('holds the most back while it has no coins to weigh', async () => {
    renderPage({ state, mintlayer: { utxos: [] } })
    type('1')
    await waitFor(() => expect(fee()).toHaveTextContent('≈ 0.25 ML'))

    expect(screen.getByTestId('send-max')).toBeDisabled()
  })

  test('switches between ML and dollars', async () => {
    renderPage({ state })
    type('3')
    expect(screen.getByTestId('send-flip')).toHaveTextContent('≈ $6.00')

    fireEvent.click(screen.getByTestId('send-flip'))
    expect(amountInput()).toHaveValue('6')
    expect(screen.getByText('USD')).toBeInTheDocument()
    expect(screen.getByTestId('send-flip')).toHaveTextContent('≈ 3 ML')

    type('5.555')
    expect(amountInput()).toHaveValue('5.55')

    fireEvent.click(screen.getByTestId('send-flip'))
    expect(amountInput()).toHaveValue('2.775')

    fireEvent.click(screen.getByTestId('send-flip'))
    await waitFor(() => expect(screen.getByTestId('send-max')).toBeEnabled())
    fireEvent.click(screen.getByTestId('send-max'))
    expect(screen.queryByText('USD')).not.toBeInTheDocument()
  })

  test('sizes the amount to what is typed where the browser cannot', () => {
    renderPage({ state })
    type('12.5')
    expect(amountInput().style.width).toBe('4ch')
  })

  test('leaves the sizing to the browser where it can', () => {
    window.CSS = { supports: () => true }
    renderPage({ state })
    type('12.5')
    expect(amountInput().style.width).toBe('')
    delete window.CSS
  })

  test('offers no dollars on testnet', () => {
    renderPage({ state, network: 'testnet' })
    expect(screen.queryByTestId('send-flip')).not.toBeInTheDocument()
  })

  test.each([
    [
      new Error(
        'Not enough coin UTXOs: required 10000000000000000 atoms (outputs + fee), selected 26330000000000',
      ),
      'Insufficient balance',
    ],
    [
      new Error(
        'Not enough token UTXOs for tmltk1une5v627lk0cln0y4g8cxxvk62rye9qaqp97h2m5r5puljyqzgrqrq5530: required 10000000 atoms, selected 50000',
      ),
      'Insufficient token balance',
    ],
    [new Error('Network down'), 'Network down'],
    [{}, 'Could not work out the fee for this payment'],
  ])('says why the fee could not be worked out', async (failure, message) => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    client.buildTransaction.mockRejectedValue(failure)
    renderPage({ state })
    type('1')
    await waitFor(() => expect(error()).toHaveTextContent(message))
    expect(fee()).toHaveTextContent('Network fee —')
    expect(console.error).toHaveBeenCalledWith(
      'Fee calculation failed:',
      failure,
    )
    console.error.mockRestore()
  })

  test('waits for the SDK client before quoting', async () => {
    renderPage({ state, mintlayer: { client: null } })
    type('1')

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450))
    })
    expect(fee()).toHaveTextContent('Network fee —')
    expect(error()).toBeEmptyDOMElement()
    expect(client.buildTransaction).not.toHaveBeenCalled()
  })

  test('lets a failed review be tried again as it is', async () => {
    renderPage({ state })
    type('1')
    await waitFor(() => expect(review()).toBeEnabled())

    client.buildTransaction.mockRejectedValueOnce(new Error('Gone stale'))
    await act(async () => {
      fireEvent.click(review())
    })
    expect(error()).toHaveTextContent('Gone stale')
    expect(review()).toBeEnabled()

    await act(async () => {
      fireEvent.click(review())
    })
    expect(client.signTransaction).toHaveBeenCalledTimes(1)
    expect(error()).toBeEmptyDOMElement()
  })

  test('says why the transaction could not be handed to signing', async () => {
    renderPage({ state })
    type('1')
    await waitFor(() => expect(review()).toBeEnabled())

    client.buildTransaction.mockRejectedValueOnce(new Error('Gone stale'))
    await act(async () => {
      fireEvent.click(review())
    })
    expect(error()).toHaveTextContent('Gone stale')

    type('1.2')
    await waitFor(() => expect(review()).toBeEnabled())
    client.buildTransaction.mockRejectedValueOnce(
      new Error(
        'Not enough coin UTXOs: required 120000000000 atoms (outputs + fee), selected 0',
      ),
    )
    await act(async () => {
      fireEvent.click(review())
    })
    expect(error()).toHaveTextContent('Insufficient balance')

    type('1.1')
    await waitFor(() => expect(review()).toBeEnabled())
    expect(error()).toBeEmptyDOMElement()

    client.buildTransaction.mockRejectedValueOnce({})
    await act(async () => {
      fireEvent.click(review())
    })
    expect(error()).toHaveTextContent(
      'Could not work out the fee for this payment',
    )
  })

  test('drops a quote that arrives after the amount changed', async () => {
    let resolveFirst
    client.buildTransaction.mockImplementationOnce(
      () => new Promise((resolve) => (resolveFirst = resolve)),
    )
    renderPage({ state })
    type('1')
    await waitFor(() => expect(client.buildTransaction).toHaveBeenCalled())

    type('2')
    await act(async () => resolveFirst(built('9')))
    await waitFor(() => expect(fee()).toHaveTextContent('≈ 0.25 ML'))
  })

  test('drops a failure that arrives after the amount changed', async () => {
    let rejectFirst
    client.buildTransaction.mockImplementationOnce(
      () => new Promise((_, reject) => (rejectFirst = reject)),
    )
    renderPage({ state })
    type('1')
    await waitFor(() => expect(client.buildTransaction).toHaveBeenCalled())

    type('2')
    await act(async () => rejectFirst(new Error('late')))
    await waitFor(() => expect(fee()).toHaveTextContent('≈ 0.25 ML'))
    expect(error()).toBeEmptyDOMElement()
  })
})

describe('a token', () => {
  const state = { asset: 'tkn', address: ML_ADDRESS }

  test('offers all of itself at once, its fee being paid in ML', () => {
    renderPage({ state })

    fireEvent.click(screen.getByTestId('send-max'))
    expect(amountInput()).toHaveValue('100')
  })

  test('stays with the token when its details drop out for a moment', () => {
    const view = renderPage({ state })
    type('5')

    view.rerender(pageOf({ state, mintlayer: { tokenBalances: {} } }))

    expect(screen.getByTestId('send-amount-step')).toBeInTheDocument()
    expect(screen.getByText('LAZY')).toBeInTheDocument()
    expect(amountInput()).toHaveValue('5')
  })

  test('is transferred from the wallet’s own coins and paid for in ML', async () => {
    const details = { token_id: 'tkn', number_of_decimals: 2 }
    Mintlayer.getTokenById.mockResolvedValue(details)
    client.buildTransaction.mockResolvedValue(built('0.3'))
    renderPage({ state })
    type('100')
    await waitFor(() => expect(fee()).toHaveTextContent('≈ 0.3 ML'))
    expect(Mintlayer.getTokenById).toHaveBeenLastCalledWith('tkn')
    expect(client.buildTransaction).toHaveBeenLastCalledWith({
      type: 'Transfer',
      params: {
        to: ML_ADDRESS,
        amount: 100,
        token_id: 'tkn',
        token_details: details,
      },
      opts: { withUTXO: [{ utxo: 1 }] },
    })
    expect(review()).toBeEnabled()

    fireEvent.click(screen.getByTestId('send-max'))
    expect(amountInput()).toHaveValue('100')
    expect(screen.queryByTestId('send-flip')).not.toBeInTheDocument()
  })

  test('says when there is not ML enough for the fee', async () => {
    renderPage({ state, mintlayer: { balance: 0.1 } })
    type('5')
    await waitFor(() =>
      expect(error()).toHaveTextContent('Not enough ML to pay the network fee'),
    )
  })
})

describe('Bitcoin', () => {
  const state = { asset: 'Bitcoin', address: BTC_ADDRESS }

  test('quotes the chosen speed and takes the approved quote to review', async () => {
    renderPage({ state })

    await waitFor(() => expect(Electrum.getFeesEstimates).toHaveBeenCalled())
    type('0.001')
    await waitFor(() =>
      expect(fee()).toHaveTextContent('≈ 0.00001 BTC · 20 sat/vB'),
    )
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(expect.arrayContaining(['Slow · 5', 'Medium · 20', 'Fast · 30']))
    expect(BTCTransaction.calculateBtcTransactionFee).toHaveBeenCalledWith({
      to: BTC_ADDRESS,
      amount: 100000,
      utxos: [{ value: 1 }],
      feeRate: 20,
      walletType: 'taproot',
    })

    fireEvent.click(screen.getByRole('button', { name: 'Fast · 30' }))
    await waitFor(() =>
      expect(
        BTCTransaction.calculateBtcTransactionFee,
      ).toHaveBeenLastCalledWith(expect.objectContaining({ feeRate: 30 })),
    )
    await waitFor(() => expect(review()).toBeEnabled())

    await act(async () => {
      fireEvent.click(review())
    })
    expect(location.pathname).toBe(
      '/wallet/Bitcoin/send-btc-transaction/confirm',
    )
    expect(location.state).toEqual({
      address: BTC_ADDRESS,
      amountInCrypto: '0.001',
      amountInFiat: '50.00',
      fee: 30,
      totalFeeFiat: '0.50',
      totalFeeCrypto: '0.00001',
      totalFeeSatoshi: 1000,
      approvedUtxos: [{ value: 1 }],
      btcWalletType: 'taproot',
      walletType: {
        name: 'Bitcoin',
        ticker: 'BTC',
        chain: 'bitcoin',
        tokenId: null,
      },
      transactionAmount: 0.001,
    })
  })

  test('falls back to native SegWit and to no coins it has not loaded', async () => {
    Account.getAccount.mockResolvedValue({})
    render(
      <AccountContext.Provider value={{ accountID: 'acc' }}>
        <SettingsContext.Provider value={{ networkType: 'mainnet' }}>
          <BitcoinContext.Provider value={{ btcUtxos: undefined }}>
            <MintlayerContext.Provider value={{ client, balance: 1 }}>
              <MemoryRouter
                initialEntries={[{ pathname: '/send/amount', state }]}
              >
                <Routes>
                  <Route
                    path="/send/amount"
                    element={<SendAmountPage />}
                  />
                </Routes>
              </MemoryRouter>
            </MintlayerContext.Provider>
          </BitcoinContext.Provider>
        </SettingsContext.Provider>
      </AccountContext.Provider>,
    )
    await waitFor(() => expect(Electrum.getFeesEstimates).toHaveBeenCalled())
    type('0.001')
    await waitFor(() =>
      expect(
        BTCTransaction.calculateBtcTransactionFee,
      ).toHaveBeenLastCalledWith(
        expect.objectContaining({ utxos: [], walletType: 'nativeSegwit' }),
      ),
    )
  })

  test('says when mainnet gives no fee rates', async () => {
    Electrum.getFeesEstimates.mockResolvedValue('{}')
    renderPage({ state })

    await waitFor(() =>
      expect(error()).toHaveTextContent(
        'Could not load the network fee rates. Try again in a moment.',
      ),
    )
    expect(screen.getByRole('button', { name: 'Medium' })).toBeInTheDocument()
  })

  test('pays the least that relays on testnet when it is given no rates', async () => {
    Electrum.getFeesEstimates.mockResolvedValue('{}')
    renderPage({ state, network: 'testnet' })

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Medium · 1' }),
      ).toBeInTheDocument(),
    )
    type('0.001')
    await waitFor(() =>
      expect(fee()).toHaveTextContent('≈ 0.00001 BTC · 1 sat/vB'),
    )
    expect(BTCTransaction.calculateBtcTransactionFee).toHaveBeenLastCalledWith(
      expect.objectContaining({ feeRate: 1 }),
    )
  })

  test('says when the fee rates cannot be read', async () => {
    Electrum.getFeesEstimates.mockRejectedValue(new Error('down'))
    renderPage({ state })

    await waitFor(() =>
      expect(error()).toHaveTextContent(
        'Could not load the network fee rates. Try again in a moment.',
      ),
    )
    type('0.001')
    expect(BTCTransaction.calculateBtcTransactionFee).not.toHaveBeenCalled()
  })

  test('ignores fee rates that arrive after it closed', async () => {
    let resolveRates
    Electrum.getFeesEstimates.mockReturnValue(
      new Promise((resolve) => (resolveRates = resolve)),
    )
    const { unmount } = renderPage({ state })
    unmount()
    await act(async () => resolveRates(JSON.stringify({ 4: 20 })))
    expect(BTCTransaction.calculateBtcTransactionFee).not.toHaveBeenCalled()
  })

  test('ignores a failure to read rates after it closed', async () => {
    let rejectRates
    Electrum.getFeesEstimates.mockReturnValue(
      new Promise((_, reject) => (rejectRates = reject)),
    )
    const { unmount } = renderPage({ state })
    unmount()
    await act(async () => rejectRates(new Error('late')))
    expect(BTCTransaction.calculateBtcTransactionFee).not.toHaveBeenCalled()
  })

  test('sends the most there is less what spending every coin costs', async () => {
    renderPage({ state })

    await waitFor(() => expect(screen.getByTestId('send-max')).toBeEnabled())
    expect(BTCTransaction.calculateBtcTransactionFee).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 1000000, feeRate: 20 }),
    )

    fireEvent.click(screen.getByTestId('send-max'))
    expect(amountInput()).toHaveValue('0.00999')
  })
})
