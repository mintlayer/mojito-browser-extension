import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { MintlayerContext, SettingsContext } from '@Contexts'

import SendPage from './SendPage'

const ML_ADDRESS = 'tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf'
const BTC_ADDRESS = 'tb1q5dh2dpel6vmarmpc678assqhzgjguga00ggc7y'
const mockState = {}

jest.mock('@Hooks', () => ({
  useBtcWalletInfo: () => mockState.btc,
  useExchangeRates: () => ({ exchangeRate: 2 }),
  useTokenPrices: () => ({ tokenPrices: {} }),
}))

let location
const Where = () => {
  location = useLocation()
  return null
}

const renderPage = ({ state, network = 'testnet', mintlayer = {} } = {}) =>
  render(
    <SettingsContext.Provider value={{ networkType: network }}>
      <MintlayerContext.Provider
        value={{
          balance: 162.596,
          tokenBalances: {
            tkn: {
              balance: 10,
              token_info: {
                token_ticker: { string: 'LAZY' },
                number_of_decimals: 2,
              },
            },
            broken: { balance: 1, token_info: {} },
            bare: { token_info: { token_ticker: { string: 'BARE' } } },
          },
          transactions: [
            {
              kind: 'sent',
              counterparty: ML_ADDRESS,
              value: 1.1,
              token_id: undefined,
            },
          ],
          tokenMap: {},
          ...mintlayer,
        }}
      >
        <MemoryRouter initialEntries={[{ pathname: '/send', state }]}>
          <Routes>
            <Route
              path="/send"
              element={<SendPage />}
            />
            <Route
              path="*"
              element={<Where />}
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>,
  )

const recipient = () => screen.getByTestId('send-recipient')
const cont = () => screen.getByTestId('step-continue')

beforeEach(() => {
  mockState.btc = {
    balance: '0.00296584',
    transactions: [{ kind: 'sent', counterparty: BTC_ADDRESS, value: 0.001 }],
  }
  Object.assign(navigator, {
    clipboard: { readText: jest.fn().mockResolvedValue(` ${ML_ADDRESS} `) },
  })
})

test('opens on Mintlayer and waits for a recipient', () => {
  renderPage()

  expect(screen.getByRole('heading', { name: 'Send' })).toBeVisible()
  expect(screen.getByLabelText('Step 1 of 3')).toBeInTheDocument()
  expect(screen.getByTestId('asset-picker')).toHaveTextContent(
    'Mintlayer (Testnet)162.5960 ML',
  )
  expect(cont()).toBeDisabled()
  expect(screen.getByTestId('send-recipient-error')).toBeEmptyDOMElement()
})

test('turns away an address of the wrong kind and takes a right one', () => {
  renderPage()

  fireEvent.change(recipient(), { target: { value: BTC_ADDRESS } })
  expect(screen.getByRole('alert')).toHaveTextContent(
    "This doesn't look like a Mintlayer address",
  )
  expect(recipient()).toHaveClass('invalid')
  expect(cont()).toBeDisabled()

  fireEvent.change(recipient(), { target: { value: ` ${ML_ADDRESS} ` } })
  expect(cont()).toBeEnabled()
  fireEvent.click(cont())

  expect(location.pathname).toBe('/send/amount')
  expect(location.state).toEqual({ asset: 'Mintlayer', address: ML_ADDRESS })
})

test('offers the addresses paid before', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('recipient-row'))
  expect(recipient()).toHaveValue(ML_ADDRESS)
  expect(screen.getByText('Sent 1.1 ML')).toBeInTheDocument()
})

test('lists the recipients beside the form in the wide view', () => {
  renderPage()

  expect(screen.getByTestId('send-step')).toHaveClass('split')
  const aside = screen.getByText('Recent').parentElement
  expect(aside).toHaveClass('aside')
  expect(aside).toContainElement(screen.getByTestId('recipient-row'))
  expect(aside).not.toContainElement(recipient())
})

test('opens on the asset it was sent from, with its own recipients', () => {
  renderPage({ state: { asset: 'Bitcoin', address: BTC_ADDRESS } })

  expect(screen.getByTestId('asset-picker')).toHaveTextContent(
    'Bitcoin (Testnet)0.0029 BTC',
  )
  expect(recipient()).toHaveValue(BTC_ADDRESS)
  expect(screen.getByText('Sent 0.001 BTC')).toBeInTheDocument()
  expect(cont()).toBeEnabled()
})

test('falls back to Mintlayer for an asset it does not hold', () => {
  renderPage({ state: { asset: 'gone' }, network: 'mainnet' })

  expect(screen.getByTestId('asset-picker')).toHaveTextContent(
    'Mintlayer162.5960 ML',
  )
})

test('picks another asset, keeping the address on the same chain', () => {
  renderPage()
  fireEvent.change(recipient(), { target: { value: ML_ADDRESS } })

  fireEvent.click(screen.getByTestId('asset-picker'))
  expect(
    screen.getAllByRole('radio').map((option) => option.textContent),
  ).toEqual([
    '₿Bitcoin (Testnet)0.0029 BTC',
    'Mintlayer (Testnet)162.5960 ML',
    'LAZLAZY (Testnet)10.00 LAZY',
    'BARBARE (Testnet)0.0000 BARE',
  ])
  fireEvent.click(screen.getByRole('radio', { name: /LAZY/ }))
  expect(screen.getByTestId('asset-picker')).toHaveTextContent('LAZY')
  expect(recipient()).toHaveValue(ML_ADDRESS)

  fireEvent.click(screen.getByTestId('asset-picker'))
  fireEvent.click(screen.getByRole('radio', { name: /Bitcoin/ }))
  expect(recipient()).toHaveValue('')
})

test('closes the asset sheet without a change', () => {
  renderPage()
  fireEvent.click(screen.getByTestId('asset-picker'))
  fireEvent.click(document.querySelector('.backdrop'))

  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
})

test('pastes an address, and ignores a clipboard it cannot read', async () => {
  renderPage()

  await act(async () => {
    fireEvent.click(screen.getByTestId('send-paste'))
  })
  expect(recipient()).toHaveValue(ML_ADDRESS)

  navigator.clipboard.readText.mockRejectedValueOnce(new Error('denied'))
  fireEvent.change(recipient(), { target: { value: 'kept' } })
  await act(async () => {
    fireEvent.click(screen.getByTestId('send-paste'))
  })
  expect(recipient()).toHaveValue('kept')
})

test('copes with no history and no balances yet', () => {
  mockState.btc = { balance: undefined, transactions: undefined }
  renderPage({
    mintlayer: {
      balance: undefined,
      tokenBalances: undefined,
      transactions: undefined,
    },
  })

  expect(screen.queryByTestId('recipient-row')).not.toBeInTheDocument()
  expect(screen.getByTestId('asset-picker')).toHaveTextContent('0.0000 ML')

  fireEvent.click(screen.getByTestId('asset-picker'))
  fireEvent.click(screen.getByRole('radio', { name: /Bitcoin/ }))
  expect(screen.queryByTestId('recipient-row')).not.toBeInTheDocument()
})
