import React from 'react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { render, screen, fireEvent, within } from '@testing-library/react'

const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

jest.mock('@Browser', () => ({
  __esModule: true,
  Browser: {},
  sendPopupResponse: jest.fn(),
}))

jest.mock('@Contexts', () => {
  const React = require('react')
  const makeCtx = (value) => React.createContext(value)
  return {
    __esModule: true,
    AccountContext: makeCtx({
      accountName: 'Main wallet',
      addresses: {
        btcAddresses: {
          btcReceivingAddresses: ['bc1qold'],
          btcChangeAddresses: [],
        },
        mlAddresses: {
          mlReceivingAddresses: ['mtc1qoldreceivingaddress'],
          mlChangeAddresses: [],
        },
      },
    }),
    SettingsContext: makeCtx({ networkType: 'mainnet' }),
    BitcoinContext: makeCtx({}),
    MintlayerContext: makeCtx({}),
  }
})

const request = {
  origin: 'https://bridge.example',
  requestId: 'r1',
  permissions: ['bitcoin'],
}

const page = (state) => (
  <MemoryRouter initialEntries={[{ pathname: '/connect', state }]}>
    <ErrorBoundary>
      <Routes>
        <Route
          path="/connect"
          element={<ConnectionPage />}
        />
      </Routes>
    </ErrorBoundary>
  </MemoryRouter>
)

const renderAt = (state) => render(page(state))

const renderWith = ({
  addresses,
  accountName = 'Main wallet',
  networkType = 'mainnet',
  unusedAddresses = {},
  state = { request },
}) =>
  render(
    <AccountContext.Provider value={{ addresses, accountName }}>
      <SettingsContext.Provider value={{ networkType }}>
        <MintlayerContext.Provider value={{ unusedAddresses }}>
          {page(state)}
        </MintlayerContext.Provider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

// Required after the jest.mock hoisting block.
// eslint-disable-next-line import/first
const ConnectionPage = require('./ConnectionPage').default
// eslint-disable-next-line import/first
const {
  AccountContext,
  MintlayerContext,
  SettingsContext,
} = require('@Contexts')
// eslint-disable-next-line import/first
const { sendPopupResponse } = require('@Browser')
// eslint-disable-next-line import/first
const { ErrorBoundary } = require('@BasicComponents')

const NEW_STORE = {
  mlAddresses: {
    mlReceivingAddresses: ['mtc1qnewreceivingaddress'],
    mlChangeAddresses: ['mtc1qchange0', 'mtc1qchange1'],
    mlReceivingPublicKeys: [{ 1: 2 }, { 3: 4 }],
    mlChangePublicKeys: [{ 5: 6 }, { 7: 8 }],
  },
  btcAddresses: {
    btcReceivingAddresses: [{ bc1qnew: { pubkey: { 1: 2 } } }],
    btcChangeAddresses: [{ bc1qnewc: { pubkey: { 3: 4 } } }],
  },
}

const connectResult = () => sendPopupResponse.mock.calls[0][0].result

describe('ConnectionPage', () => {
  beforeEach(() => {
    sendPopupResponse.mockClear()
  })

  afterAll(() => {
    errorSpy.mockRestore()
  })

  it('names the site, the wallet it would see and what it could do', () => {
    renderWith({ addresses: NEW_STORE, networkType: 'testnet' })

    const site = screen.getByTestId('connect-site')
    expect(
      within(site).getByRole('heading', { name: 'bridge.example' }),
    ).toBeInTheDocument()
    expect(within(site).getByText('https://bridge.example')).toBeInTheDocument()
    expect(
      screen.getByText('wants to connect to your wallet.'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('connect-details')).toHaveTextContent(
      'WalletMain walletmtc1qne…ress' + 'NetworkMintlayer Testnet',
    )
    expect(screen.getByText('It will be able to')).toBeInTheDocument()
    expect(
      screen.getByText('See your addresses and their public keys'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Ask you to sign transactions and messages — nothing is signed without you',
      ),
    ).toBeInTheDocument()
    expect(screen.getByTestId('trust-note')).toHaveTextContent(
      'Only connect to sites you trust. You can disconnect it in Settings.',
    )
  })

  it('names an unknown website as such and a wallet without a name', () => {
    renderWith({
      addresses: NEW_STORE,
      accountName: '',
      state: { request: { requestId: 'r1' } },
    })

    const site = screen.getByTestId('connect-site')
    expect(
      within(site).getByRole('heading', { name: 'Unknown website' }),
    ).toBeInTheDocument()
    expect(within(site).queryByText(/^https?:/)).not.toBeInTheDocument()
    expect(screen.getByTestId('connect-details')).toHaveTextContent(
      'WalletYour wallet',
    )
    expect(screen.getByTestId('connect-details')).toHaveTextContent(
      'NetworkMintlayer',
    )

    fireEvent.click(screen.getByTestId('connect-button'))
    expect(sendPopupResponse.mock.calls[0][0].origin).toBe('Unknown Website')
  })

  it('connects with an old-store addresses blob (no public keys) without crashing', () => {
    renderAt({ request })

    expect(screen.queryByTestId('error-boundary')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('connect-button'))

    expect(sendPopupResponse).toHaveBeenCalledTimes(1)
    const payload = sendPopupResponse.mock.calls[0][0]
    expect(payload.method).toBe('connect')
    expect(payload.requestId).toBe('r1')
    expect(payload.origin).toBe('https://bridge.example')
    expect(payload.result.addressesByChain.mintlayer).toEqual({
      receiving: ['mtc1qoldreceivingaddress'],
      change: [],
      publicKeys: { receiving: [], change: [] },
    })
    expect(payload.result.addressesByChain.bitcoin).toEqual({
      receiving: ['bc1qold'],
      publicKeys: { receiving: [] },
    })
  })

  it('hands the site both branches, the next change address first', () => {
    renderWith({
      addresses: NEW_STORE,
      unusedAddresses: { change: 'mtc1qchange1' },
    })

    fireEvent.click(screen.getByTestId('connect-button'))

    const result = connectResult()
    expect(result.connected).toBe(true)
    expect(result.network).toBe('mainnet')
    expect(typeof result.timestamp).toBe('number')
    expect(result.address).toEqual({
      mainnet: {
        receiving: ['mtc1qnewreceivingaddress'],
        change: ['mtc1qchange1', 'mtc1qchange0'],
      },
    })
    expect(result.addressesByChain.mintlayer).toEqual({
      receiving: ['mtc1qnewreceivingaddress'],
      change: ['mtc1qchange1', 'mtc1qchange0'],
      publicKeys: { receiving: ['02', '04'], change: ['08', '06'] },
    })
    expect(result.addressesByChain.bitcoin).toEqual({
      receiving: ['bc1qnew'],
      publicKeys: { receiving: ['02'] },
    })
  })

  it('omits the bitcoin block when the site never asked for the bitcoin permission', () => {
    renderWith({
      addresses: NEW_STORE,
      state: {
        request: {
          origin: 'https://bridge.example',
          requestId: 'r1',
          permissions: [],
        },
      },
    })

    expect(screen.queryByTestId('bitcoin-data')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('connect-button'))

    expect(connectResult().addressesByChain.bitcoin).toBeUndefined()
    expect(connectResult().address.mainnet.receiving).toEqual([
      'mtc1qnewreceivingaddress',
    ])
  })

  it('omits the bitcoin block when no BTC address data exists', () => {
    renderWith({
      addresses: { mlAddresses: { mlReceivingAddresses: ['mtc1qonlyml'] } },
    })

    fireEvent.click(screen.getByTestId('connect-button'))

    expect(sendPopupResponse).toHaveBeenCalledTimes(1)
    expect(connectResult().addressesByChain.bitcoin).toBeUndefined()
  })

  it('connects on submit too', () => {
    renderWith({ addresses: NEW_STORE })

    fireEvent.submit(screen.getByTestId('connect-button').closest('form'))

    expect(sendPopupResponse).toHaveBeenCalledTimes(1)
    expect(connectResult().connected).toBe(true)
  })

  it('rejects with a null result', () => {
    renderAt({ request })

    fireEvent.click(screen.getByTestId('reject-button'))

    expect(sendPopupResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'connect',
        requestId: 'r1',
        origin: 'https://bridge.example',
        result: null,
      }),
    )
  })

  it.each([
    ['no addresses', null],
    ['no receiving addresses', { mlAddresses: { mlReceivingAddresses: [] } }],
    ['a broken address list', { mlAddresses: { mlReceivingAddresses: 'x' } }],
  ])(
    'warns, disables Connect and does not respond with %s',
    (_case, addresses) => {
      renderWith({ addresses })

      expect(screen.getByTestId('incomplete-data-warning')).toBeInTheDocument()
      expect(screen.getByTestId('connect-button')).toBeDisabled()
      expect(screen.getByTestId('connect-details')).toHaveTextContent(
        'WalletMain walletNetwork',
      )

      fireEvent.click(screen.getByTestId('connect-button'))
      fireEvent.submit(screen.getByTestId('connect-button').closest('form'))
      expect(sendPopupResponse).not.toHaveBeenCalled()

      fireEvent.click(screen.getByTestId('reject-button'))
      expect(sendPopupResponse).toHaveBeenCalledWith(
        expect.objectContaining({ result: null }),
      )
    },
  )

  // `permissions` is dApp-supplied: a value that is not an array is read
  // as "no permissions asked", so the approval still renders and stays
  // answerable instead of crashing into the error fallback.
  it.each([
    ['a number', 42],
    ['an object', {}],
    ['a string', 'bitcoin'],
  ])(
    'renders an answerable approval when permissions is %s',
    (_shape, permissions) => {
      renderWith({
        addresses: { mlAddresses: { mlReceivingAddresses: ['mtc1qnew'] } },
        state: { request: { ...request, permissions } },
      })

      expect(screen.queryByTestId('error-boundary')).not.toBeInTheDocument()
      expect(screen.getByTestId('reject-button')).toBeInTheDocument()
      expect(screen.getByTestId('connect-button')).toBeInTheDocument()
      expect(screen.queryByRole('switch')).not.toBeInTheDocument()
      expect(screen.queryByText('Provide Bitcoin data')).not.toBeInTheDocument()

      fireEvent.click(screen.getByTestId('reject-button'))
      expect(sendPopupResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'connect',
          requestId: 'r1',
          result: null,
        }),
      )
    },
  )

  describe('Bitcoin data switch', () => {
    const addresses = {
      mlAddresses: { mlReceivingAddresses: ['mtc1qnew'] },
      btcAddresses: {
        btcReceivingAddresses: ['bc1qnew'],
        btcChangeAddresses: [],
      },
    }

    it('shows the switch and shares Bitcoin data while it is left on', () => {
      renderWith({ addresses })

      expect(screen.queryByTestId('error-boundary')).not.toBeInTheDocument()
      expect(screen.getByText('Provide Bitcoin data')).toBeInTheDocument()
      expect(
        screen.getByRole('switch', { name: 'Provide Bitcoin data' }),
      ).toBeChecked()

      fireEvent.click(screen.getByTestId('connect-button'))

      expect(sendPopupResponse).toHaveBeenCalledTimes(1)
      expect(connectResult().addressesByChain.bitcoin.receiving).toEqual([
        'bc1qnew',
      ])
    })

    it('shares no Bitcoin data once the user switches it off', () => {
      renderWith({ addresses })

      fireEvent.click(screen.getByRole('switch'))
      expect(screen.getByRole('switch')).not.toBeChecked()

      fireEvent.click(screen.getByTestId('connect-button'))

      expect(sendPopupResponse).toHaveBeenCalledTimes(1)
      const { addressesByChain } = connectResult()
      expect(addressesByChain).not.toHaveProperty('bitcoin')
      expect(addressesByChain.mintlayer.receiving).toEqual(['mtc1qnew'])
    })
  })
})
