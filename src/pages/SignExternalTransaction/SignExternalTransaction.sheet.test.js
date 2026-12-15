import React from 'react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { sendPopupResponse } from '@Browser'
import { SignTransaction as SignTxHelpers } from '@Helpers'
import { Account } from '@Entities'

jest.mock('@Browser', () => {
  /* eslint-disable-next-line no-undef */
  global.chrome = {
    runtime: { sendMessage: jest.fn(), lastError: null },
    storage: {
      local: {
        get: jest.fn((_keys, cb) => cb && cb({})),
        set: jest.fn((_items, cb) => cb && cb()),
        remove: jest.fn((_keys, cb) => cb && cb()),
      },
      onChanged: { addListener: jest.fn(), removeListener: jest.fn() },
    },
    windows: { getCurrent: jest.fn((cb) => cb({ id: 1 })) },
  }
  const api = {
    runtime: global.chrome.runtime,
    storage: global.chrome.storage,
    windows: global.chrome.windows,
    sendPopupResponse: jest.fn(),
    notifyApprovalDisplayed: jest.fn(),
  }
  return {
    __esModule: true,
    Browser: api,
    runtime: api.runtime,
    storage: api.storage,
    sendPopupResponse: api.sendPopupResponse,
    notifyApprovalDisplayed: api.notifyApprovalDisplayed,
  }
})

jest.mock('../../services/Crypto/Mintlayer/@mintlayerlib-js', () => ({
  __esModule: true,
  Network: Object.freeze({
    Mainnet: 0,
    0: 'Mainnet',
    Testnet: 1,
    1: 'Testnet',
  }),
}))

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: {
    hasPasskey: jest.fn(),
    unlockAccount: jest.fn(),
    unlockHtlsSecret: jest.fn(),
    saveProvidedHtlsSecret: jest.fn(),
    getPasswordWithPasskey: jest.fn(),
  },
}))

jest.mock('@Contexts', () => {
  const React = require('react')
  const makeCtx = (value) => React.createContext(value)
  return {
    __esModule: true,
    AccountContext: makeCtx({
      accountID: 'sheet-test-account',
      addresses: {
        btcAddresses: { btcReceivingAddresses: [], btcChangeAddresses: [] },
        mlAddresses: {
          mlReceivingAddresses: ['tmt1qwalletreceiving'],
          mlChangeAddresses: ['tmt1qwalletchange'],
        },
      },
    }),
    SettingsContext: makeCtx({ networkType: 'testnet' }),
    BitcoinContext: makeCtx({}),
    MintlayerContext: makeCtx({
      currentHeight: 100,
      setAllDataFetching: jest.fn(),
      tokenMap: {},
      allNetworkTokensData: [],
    }),
    ExchangeRatesContext: makeCtx({}),
  }
})

jest.mock('../../utils/Helpers/ML/SignTransaction', () => {
  const actual = jest.requireActual('../../utils/Helpers/ML/SignTransaction')
  return {
    __esModule: true,
    ...actual,
    getTransactionBINrepresentation: jest.fn(() => ({
      inputs: [new Uint8Array([1])],
      outputs: [new Uint8Array([2])],
      transactionsize: 10,
      feeRate: '100000000',
    })),
    getTransactionHEX: jest.fn(() => 'aabbccdd'),
    getTransactionIntent: jest.fn(() => 'eeff0011'),
    getTransactionId: jest.fn(() => 'site-txid'),
  }
})

jest.mock('../../services/Crypto/Mintlayer/Mintlayer', () => {
  const actual = jest.requireActual('../../services/Crypto/Mintlayer/Mintlayer')
  return {
    __esModule: true,
    ...actual,
    getWalletPrivKeysList: jest.fn(() => ({
      mlReceivingPrivKeys: {},
      mlChangePrivKeys: {},
    })),
  }
})

const baseRequest = {
  request: {
    origin: 'https://bridge.example',
    requestId: 'intent-ack-1',
    network: 'testnet',
    data: {
      chain: 'mintlayer',
      txData: {
        JSONRepresentation: {
          inputs: [
            {
              input: {
                index: 0,
                input_type: 'UTXO',
                source_id:
                  '3e0c04ce80dff7dfae5be22b9ada59f0338d2a6ad6204aa1320a2fa5d6ca7afa',
                source_type: 'Transaction',
              },
              utxo: {
                destination: 'tmt1qwalletreceiving',
                value: {
                  type: 'Coin',
                  amount: {
                    atoms: '1707148604300000',
                    decimal: '17071.486043',
                  },
                },
              },
            },
          ],
          outputs: [
            {
              destination: 'tmt1qattackerdestination',
              type: 'Transfer',
              value: {
                type: 'Coin',
                amount: { atoms: '1000000000000', decimal: '10' },
              },
            },
          ],
        },
      },
    },
  },
}

const renderSignPage = (state, mintlayer) => {
  const { MintlayerContext } = require('@Contexts')
  const page = (
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/wallet/Mintlayer/sign-external-transaction',
          state,
        },
      ]}
    >
      <Routes>
        <Route
          path="/wallet/:coinType/sign-external-transaction"
          element={<SignTransactionPage />}
        />
      </Routes>
    </MemoryRouter>
  )
  return render(
    mintlayer ? (
      <MintlayerContext.Provider value={mintlayer}>
        {page}
      </MintlayerContext.Provider>
    ) : (
      page
    ),
  )
}

const previousEnv = process.env.NODE_ENV
process.env.NODE_ENV = 'development'
// eslint-disable-next-line import/first
const { SignTransactionPage } = require('./SignExternalTransaction')
// eslint-disable-next-line import/first
const { MOCKS } = require('./mocks')

const request = (overrides = {}) => {
  const copy = JSON.parse(JSON.stringify(baseRequest))
  Object.assign(copy.request, overrides)
  return copy
}

describe('SignTransactionPage — the page and its sheet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    Account.hasPasskey.mockResolvedValue(false)
    Account.unlockAccount.mockResolvedValue({
      mlPrivKeys: { mlTestnetPrivateKey: 'test-private-key' },
    })
  })

  afterAll(() => {
    process.env.NODE_ENV = previousEnv
  })

  it('waits for the chain height before it lets anything be signed', async () => {
    renderSignPage(request(), {
      currentHeight: 0,
      setAllDataFetching: jest.fn(),
      tokenMap: {},
      allNetworkTokensData: [],
    })
    await act(async () => {})

    const sign = screen.getByTestId('review-confirm')
    expect(sign).toBeDisabled()
    expect(sign).toHaveTextContent('Waiting for the network…')
  })

  it('names the site, shows the transaction and says who sends it', () => {
    renderSignPage(request())

    expect(
      screen.getByRole('heading', { name: 'bridge.example' }),
    ).toBeInTheDocument()
    expect(screen.getByText('https://bridge.example')).toBeInTheDocument()
    expect(
      screen.getByText('asks you to sign a transaction.'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('transaction-summary')).toBeInTheDocument()
    expect(screen.getByTestId('security-note')).toHaveTextContent(
      'The site sends what you sign. Mojito does not send it for you.',
    )
    expect(screen.getByTestId('review-confirm')).toHaveTextContent('Sign')
    expect(screen.getByTestId('review-confirm')).toBeEnabled()
    expect(screen.queryByTestId('sign-password-sheet')).not.toBeInTheDocument()
  })

  it('names a site it cannot tell as unknown', () => {
    renderSignPage(request({ origin: undefined }))

    expect(
      screen.getByRole('heading', { name: 'Unknown website' }),
    ).toBeInTheDocument()
  })

  it('tells the site when the user rejects', () => {
    renderSignPage(request())

    fireEvent.click(screen.getByTestId('review-decline'))

    expect(sendPopupResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'signTransaction_reject',
        requestId: 'intent-ack-1',
        origin: 'https://bridge.example',
      }),
    )
  })

  it('forgets the password when the sheet is cancelled', async () => {
    renderSignPage(request())
    await act(async () => {})

    fireEvent.click(screen.getByTestId('review-confirm'))
    expect(screen.getByText('Confirm with your password')).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'wallet-password' },
    })
    expect(screen.getByTestId('review-send')).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('sign-password-sheet')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('review-confirm'))
    expect(screen.getByPlaceholderText('Enter your password')).toHaveValue('')
    expect(screen.getByTestId('review-send')).toBeDisabled()
  })

  it('closes the sheet from outside, unless it is signing', async () => {
    let unlock
    Account.unlockAccount.mockImplementation(
      () => new Promise((resolve) => (unlock = resolve)),
    )
    renderSignPage(request())

    fireEvent.click(screen.getByTestId('review-confirm'))
    fireEvent.click(document.querySelector('.backdrop'))
    expect(screen.queryByTestId('sign-password-sheet')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('review-confirm'))
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'wallet-password' },
    })
    fireEvent.click(screen.getByTestId('review-send'))
    await waitFor(() =>
      expect(screen.getByTestId('review-send')).toHaveTextContent('Signing…'),
    )
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

    fireEvent.click(document.querySelector('.backdrop'))
    expect(screen.getByTestId('sign-password-sheet')).toBeInTheDocument()

    unlock({ mlPrivKeys: { mlTestnetPrivateKey: 'test-private-key' } })
    await waitFor(() =>
      expect(sendPopupResponse).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'signTransaction_approve' }),
      ),
    )
  })

  const approve = async () => {
    renderSignPage(request())
    await act(async () => {})
    fireEvent.click(screen.getByTestId('review-confirm'))
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'wallet-password' },
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-send'))
    })
  }

  it('notes what it signed as on its way, since the site sends it', async () => {
    await approve()

    expect(SignTxHelpers.getTransactionId).toHaveBeenCalledWith(
      SignTxHelpers.getTransactionBINrepresentation.mock.results[0].value,
    )
    expect(JSON.parse(localStorage.getItem('ml_pending_transactions'))).toEqual(
      [
        {
          accountId: 'sheet-test-account',
          network: 'testnet',
          txid: 'site-txid',
          at: expect.any(Number),
          kind: 'sent',
          to: 'tmt1qattackerdestination',
          asset: 'ml',
          atoms: '1000000000000',
          decimals: 11,
          fee: '1706148604300000',
          spent: [
            {
              source_id:
                '3e0c04ce80dff7dfae5be22b9ada59f0338d2a6ad6204aa1320a2fa5d6ca7afa',
              index: 0,
            },
          ],
        },
      ],
    )
    expect(sendPopupResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'signTransaction_approve',
        result: 'aabbccdd',
      }),
    )
  })

  it('still answers the site when what it signed cannot be noted', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('no id')
    SignTxHelpers.getTransactionId.mockImplementationOnce(() => {
      throw failure
    })
    await approve()

    expect(console.error).toHaveBeenCalledWith(
      'Failed to note the signed transaction:',
      failure,
    )
    expect(localStorage.getItem('ml_pending_transactions')).toBeNull()
    expect(sendPopupResponse).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'signTransaction_approve' }),
    )
    console.error.mockRestore()
  })

  it('offers the password instead of this device', async () => {
    Account.hasPasskey.mockResolvedValue(true)
    renderSignPage(request())

    fireEvent.click(screen.getByTestId('review-confirm'))
    expect(
      await screen.findByText('Confirm with this device'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Use biometrics or your screen lock.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByPlaceholderText('Enter your password'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('review-send')).toBeEnabled()

    fireEvent.click(screen.getByTestId('use-password'))

    expect(screen.getByText('Confirm with your password')).toBeInTheDocument()
    expect(
      screen.getByPlaceholderText('Enter your password'),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('use-password')).not.toBeInTheDocument()
  })

  describe('with a passkey', () => {
    const openPasskeySheet = async () => {
      renderSignPage(request())
      await act(async () => {})
      fireEvent.click(screen.getByTestId('review-confirm'))
    }

    const sign = () =>
      act(async () => {
        fireEvent.click(screen.getByTestId('review-send'))
      })

    beforeEach(() => {
      Account.hasPasskey.mockResolvedValue(true)
      Account.getPasswordWithPasskey.mockResolvedValue('from-passkey')
    })

    it('signs with the password the device unwraps', async () => {
      await openPasskeySheet()
      await sign()

      expect(Account.getPasswordWithPasskey).toHaveBeenCalledWith(
        'sheet-test-account',
      )
      expect(Account.unlockAccount).toHaveBeenCalledWith(
        'sheet-test-account',
        'from-passkey',
        { wallets: ['ml'] },
      )
      expect(sendPopupResponse).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'signTransaction_approve' }),
      )
    })

    it('falls back to the password when the device says no', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {})
      Account.getPasswordWithPasskey.mockRejectedValue(
        new Error('NotAllowedError'),
      )
      await openPasskeySheet()
      await sign()

      expect(screen.getByTestId('review-error')).toHaveTextContent(
        'Passkey unlock failed — use your password instead.',
      )
      expect(screen.getByText('Confirm with your password')).toBeInTheDocument()
      expect(Account.unlockAccount).not.toHaveBeenCalled()

      fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
        target: { value: 'wallet-password' },
      })
      await sign()

      expect(Account.unlockAccount).toHaveBeenCalledWith(
        'sheet-test-account',
        'wallet-password',
        { wallets: ['ml'] },
      )
      expect(Account.getPasswordWithPasskey).toHaveBeenCalledTimes(1)
      console.error.mockRestore()
    })

    it('clears the last error when the user picks the password', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {})
      Account.unlockAccount.mockRejectedValueOnce(new Error('Locked out'))
      await openPasskeySheet()
      await sign()
      expect(screen.getByTestId('review-error')).toHaveTextContent('Locked out')

      fireEvent.click(screen.getByTestId('use-password'))

      expect(screen.queryByTestId('review-error')).not.toBeInTheDocument()
      console.error.mockRestore()
    })

    it('asks the device again once the sheet is opened again', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {})
      Account.getPasswordWithPasskey.mockRejectedValueOnce(new Error('no'))
      await openPasskeySheet()
      await sign()
      expect(
        screen.getByPlaceholderText('Enter your password'),
      ).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      fireEvent.click(screen.getByTestId('review-confirm'))

      expect(screen.getByText('Confirm with this device')).toBeInTheDocument()
      expect(screen.queryByTestId('review-error')).not.toBeInTheDocument()
      await sign()
      expect(sendPopupResponse).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'signTransaction_approve' }),
      )
      console.error.mockRestore()
    })
  })

  it('lets a developer pick a sample request when none is pending', async () => {
    renderSignPage(undefined)
    await act(async () => {})

    const samples = Object.keys(MOCKS)
    const first = screen.getByTitle(samples[0])
    const second = screen.getByTitle(samples[1])
    expect(first).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(second)

    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(first).toHaveAttribute('aria-pressed', 'false')
  })
})
