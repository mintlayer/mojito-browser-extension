import React from 'react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  within,
} from '@testing-library/react'

import { Electrum } from '@APIs'
import { Account } from '@Entities'
import { BTCTransaction } from '@Cryptos'
import { AccountContext, BitcoinContext, SettingsContext } from '@Contexts'
import ConfirmBtcTransactionPage from './ConfirmBtcTransaction'

// Keep the output readable: swallow React's act()/render noise.
const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

jest.mock('@APIs', () => ({
  __esModule: true,
  Electrum: {
    broadcastTransaction: jest.fn(),
  },
}))

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: {
    hasPasskey: jest.fn(),
    unlockAccount: jest.fn(),
    getAccount: jest.fn(),
    unlockAccountWithPasskey: jest.fn(),
  },
}))

// The gate under test is WHICH utxo set reaches the broadcast path, not the
// crypto itself: both BTCTransaction sinks are stubbed and their arguments
// asserted — a rebuild from the live context set is directly observable as a
// mismatching `utxos` argument.
jest.mock('@Cryptos', () => ({
  __esModule: true,
  BTC: {},
  BTC_ADDRESS_TYPE_ENUM: {
    LEGACY: 'legacy',
    P2SH: 'p2sh',
    NATIVE_SEGWIT: 'nativeSegwit',
  },
  BTCTransaction: {
    calculateBtcTransactionFee: jest.fn(),
    buildTransaction: jest.fn(),
  },
}))

// Real page, real modal, fake wallet state.
jest.mock('@Contexts', () => {
  const React = require('react')
  const makeCtx = (value) => React.createContext(value)
  return {
    __esModule: true,
    AccountContext: makeCtx({
      accountID: 'btc-confirm-test-account',
      addresses: {
        btcAddresses: { btcReceivingAddresses: [], btcChangeAddresses: [] },
      },
    }),
    SettingsContext: makeCtx({ networkType: 'testnet' }),
    BitcoinContext: makeCtx({
      btcUtxos: [],
      unusedAddresses: { changeAddress: 'tb1qchangeaddress' },
      fetchAllData: jest.fn(),
    }),
    MintlayerContext: makeCtx({}),
    ExchangeRatesContext: makeCtx({}),
  }
})

// Approval-time snapshot: the UTXO set as it was when the displayed fee was
// quoted on the send form.
const approvedUtxos = [
  { txid: 'aa'.repeat(32), vout: 0, value: 45000, address: 'tb1qinputone' },
  { txid: 'bb'.repeat(32), vout: 0, value: 40000, address: 'tb1qinputtwo' },
]
// Live set: a routine 2-minute background poll picked up an incoming payment
// while the user sat on the confirm page entering the password.
const liveUtxos = [
  ...approvedUtxos,
  { txid: 'cc'.repeat(32), vout: 0, value: 120000, address: 'tb1qnewutxo' },
]

const APPROVED_FEE_SAT = 7480
const BUILT_TX_HEX = 'aabbccdd'

const routeState = {
  address: 'tb1qrecipient',
  amountInCrypto: '0,0007',
  amountInFiat: '0,00',
  fee: 20,
  totalFeeFiat: '0,00',
  totalFeeCrypto: '0.0000748',
  totalFeeSatoshi: APPROVED_FEE_SAT,
  approvedUtxos,
  btcWalletType: 'nativeSegwit',
  walletType: { name: 'Bitcoin', ticker: 'BTC', chain: 'bitcoin' },
  transactionAmount: 0.0007,
}

const makeBitcoinContext = (btcUtxos) => ({
  btcUtxos,
  unusedAddresses: { changeAddress: 'tb1qchangeaddress' },
  fetchAllData: jest.fn(),
})

const renderConfirmPage = (state, bitcoinContextValue) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/confirm', state }]}>
      <Routes>
        <Route
          path="/confirm"
          element={
            <BitcoinContext.Provider value={bitcoinContextValue}>
              <ConfirmBtcTransactionPage />
            </BitcoinContext.Provider>
          }
        />
      </Routes>
    </MemoryRouter>,
  )

// Walk the real approval UI: Confirm button → password modal → Submit.
const approveAndSubmit = async () => {
  fireEvent.click(screen.getByTestId('review-confirm'))
  const passwordInput = await screen.findByPlaceholderText(
    'Enter your password',
  )
  fireEvent.change(passwordInput, { target: { value: 'password' } })
  await act(async () => {
    fireEvent.click(screen.getByTestId('review-send'))
  })
}

describe('ConfirmBtcTransaction invariant: broadcast equals approval', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    Account.hasPasskey.mockResolvedValue(false)
    Account.unlockAccount.mockResolvedValue({
      btcPrivateKeys: { btcAddressData: {}, btcHDWallet: {} },
    })
    BTCTransaction.calculateBtcTransactionFee.mockResolvedValue(
      APPROVED_FEE_SAT,
    )
    BTCTransaction.buildTransaction.mockResolvedValue([{}, BUILT_TX_HEX])
    Electrum.broadcastTransaction.mockResolvedValue('{"txid":"confirmed-txid"}')
  })

  afterAll(() => {
    errorSpy.mockRestore()
  })

  test('broadcasts the approved snapshot even though the live UTXO set changed', async () => {
    renderConfirmPage(routeState, makeBitcoinContext(liveUtxos))

    await approveAndSubmit()

    // The signing build runs against the frozen approval snapshot — the
    // newly polled UTXO (which would change the coin selection and fee)
    // never reaches the broadcast path.
    expect(BTCTransaction.buildTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ utxos: approvedUtxos }),
    )
    expect(Electrum.broadcastTransaction).toHaveBeenCalledWith(BUILT_TX_HEX)
    expect(await screen.findByTestId('sent-screen')).toBeInTheDocument()
    expect(screen.getByTestId('sent-txid')).toHaveAttribute(
      'aria-label',
      'Transaction confirmed-txid',
    )
  })

  test('broadcasts byte-identically when the live set still matches the snapshot', async () => {
    renderConfirmPage(routeState, makeBitcoinContext(approvedUtxos))

    await approveAndSubmit()

    expect(BTCTransaction.buildTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ utxos: approvedUtxos }),
    )
    expect(Electrum.broadcastTransaction).toHaveBeenCalledTimes(1)
    expect(Electrum.broadcastTransaction).toHaveBeenCalledWith(BUILT_TX_HEX)
    expect(await screen.findByTestId('sent-screen')).toBeInTheDocument()
  })

  test('aborts without broadcasting when the re-derived fee diverges from the approved fee', async () => {
    BTCTransaction.calculateBtcTransactionFee.mockResolvedValue(
      APPROVED_FEE_SAT + 100,
    )
    renderConfirmPage(routeState, makeBitcoinContext(approvedUtxos))

    await approveAndSubmit()

    expect(
      await screen.findByText(/Fee changed since approval/i),
    ).toBeInTheDocument()
    // Fail closed: no keys unlocked, nothing signed, nothing broadcast.
    expect(Account.unlockAccount).not.toHaveBeenCalled()
    expect(BTCTransaction.buildTransaction).not.toHaveBeenCalled()
    expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
  })

  test('fails closed when route state carries no approved snapshot', async () => {
    const {
      approvedUtxos: _a,
      totalFeeSatoshi: _t,
      btcWalletType: _w,
      ...legacyState
    } = routeState
    renderConfirmPage(legacyState, makeBitcoinContext(approvedUtxos))

    await approveAndSubmit()

    expect(
      await screen.findByText(/Approved transaction data is missing/i),
    ).toBeInTheDocument()
    expect(Account.unlockAccount).not.toHaveBeenCalled()
    expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
  })

  test('fails closed when the frozen trio exists but the recipient or fee rate is missing', async () => {
    // Without the recipient, buildTransaction would silently fold the
    // missing recipient output into the wallet change address.
    const { address: _address, ...noRecipient } = routeState
    const first = renderConfirmPage(
      noRecipient,
      makeBitcoinContext(approvedUtxos),
    )

    await approveAndSubmit()

    expect(
      await screen.findByText(/Approved transaction data is missing/i),
    ).toBeInTheDocument()
    expect(Account.unlockAccount).not.toHaveBeenCalled()
    expect(BTCTransaction.buildTransaction).not.toHaveBeenCalled()
    expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
    first.unmount()

    // Without the fee rate the re-quote cannot reproduce the approved fee.
    const { fee: _fee, ...noFeeRate } = routeState
    renderConfirmPage(noFeeRate, makeBitcoinContext(approvedUtxos))

    await approveAndSubmit()

    expect(
      await screen.findByText(/Approved transaction data is missing/i),
    ).toBeInTheDocument()
    expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
  })

  test('re-derives the fee from the same snapshot, targets and rate as the send form', async () => {
    renderConfirmPage(routeState, makeBitcoinContext(liveUtxos))

    await approveAndSubmit()

    expect(BTCTransaction.calculateBtcTransactionFee).toHaveBeenCalledWith({
      to: routeState.address,
      amount: 70000,
      utxos: approvedUtxos,
      feeRate: routeState.fee,
      walletType: routeState.btcWalletType,
    })
    expect(BTCTransaction.buildTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        to: routeState.address,
        amount: 70000,
        feeRate: routeState.fee,
        walletType: routeState.btcWalletType,
      }),
    )
  })
})

describe('ConfirmBtcTransaction screen', () => {
  let location
  const Where = () => {
    location = useLocation()
    return null
  }

  const renderScreen = ({
    state = routeState,
    network = 'testnet',
    bitcoin = makeBitcoinContext(approvedUtxos),
    account,
  } = {}) => {
    const page = (
      <BitcoinContext.Provider value={bitcoin}>
        <SettingsContext.Provider value={{ networkType: network }}>
          <ConfirmBtcTransactionPage />
        </SettingsContext.Provider>
      </BitcoinContext.Provider>
    )
    return render(
      <MemoryRouter
        initialEntries={['/dashboard', { pathname: '/confirm', state }]}
        initialIndex={1}
      >
        <Routes>
          <Route
            path="/confirm"
            element={
              account ? (
                <AccountContext.Provider value={account}>
                  {page}
                </AccountContext.Provider>
              ) : (
                page
              )
            }
          />
          <Route
            path="*"
            element={<Where />}
          />
        </Routes>
      </MemoryRouter>,
    )
  }

  beforeEach(() => {
    jest.clearAllMocks()
    Account.hasPasskey.mockResolvedValue(false)
    Account.unlockAccount.mockResolvedValue({
      btcPrivateKeys: { btcAddressData: {}, btcHDWallet: {} },
    })
    BTCTransaction.calculateBtcTransactionFee.mockResolvedValue(
      APPROVED_FEE_SAT,
    )
    BTCTransaction.buildTransaction.mockResolvedValue([{}, BUILT_TX_HEX])
    Electrum.broadcastTransaction.mockResolvedValue('{"txid":"confirmed-txid"}')
  })

  const openSheet = () => fireEvent.click(screen.getByTestId('review-confirm'))

  const typePassword = (password) =>
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: password },
    })

  const submit = () =>
    act(async () => {
      fireEvent.click(screen.getByTestId('review-send'))
    })

  const send = async (password = 'password') => {
    openSheet()
    if (password) typePassword(password)
    await submit()
  }

  test('reviews the payment as the mobile wallet does', () => {
    renderScreen()

    expect(screen.getByRole('heading', { name: 'Review' })).toBeVisible()
    expect(screen.getByLabelText('Step 3 of 3')).toBeInTheDocument()
    expect(screen.getByText('tb1qrecipient')).toBeInTheDocument()
    expect(screen.getByText('Bitcoin Testnet')).toBeInTheDocument()
    expect(screen.getByTestId('review-totals')).toHaveTextContent(
      'Amount0.0007 BTCNetwork fee0.0000748 BTC20 sat/vBTotal0.0007748 BTC',
    )
    expect(
      screen.getByText(
        'Transactions cannot be reversed. Check the address once more before you send.',
      ),
    ).toBeInTheDocument()
  })

  test('puts the totals and the warning beside the payment in the wide view', () => {
    renderScreen()

    expect(screen.getByTestId('btc-review')).toHaveClass('split')
    const aside = screen.getByTestId('review-totals').closest('.aside')
    expect(aside).toHaveTextContent('Transactions cannot be reversed.')
    expect(aside).not.toHaveTextContent('tb1qrecipient')
    expect(screen.getByText('tb1qrecipient').closest('.main')).not.toBeNull()
  })

  test('adds dollars on mainnet', () => {
    renderScreen({
      network: 'mainnet',
      state: { ...routeState, amountInFiat: '42.00', totalFeeFiat: '4.49' },
    })

    expect(screen.getAllByText('≈ $42.00')).toHaveLength(2)
    expect(screen.getByText('20 sat/vB · ≈ $4.49')).toBeInTheDocument()
    expect(screen.getByText('Bitcoin')).toBeInTheDocument()
  })

  test('names ML and warns of a costly pool for an old staking state', () => {
    renderScreen({
      state: {
        ...routeState,
        walletType: { name: 'Mintlayer' },
        poolData: [
          {
            cost_per_block: { decimal: 1000 },
            margin_ratio_per_thousand: '1%',
          },
        ],
      },
    })

    expect(screen.getByTestId('review-totals')).toHaveTextContent('ML')
    expect(
      screen.getByText(/The pool you are using has a high cost per block/),
    ).toBeInTheDocument()
  })

  test('does not warn of a pool on fair terms', () => {
    renderScreen({
      state: {
        ...routeState,
        poolData: [
          { cost_per_block: { decimal: 0 }, margin_ratio_per_thousand: '1%' },
        ],
      },
    })

    expect(screen.queryByText(/high cost per block/)).not.toBeInTheDocument()
  })

  test('warns of a pool with a high margin', () => {
    renderScreen({
      state: {
        ...routeState,
        poolData: [
          { cost_per_block: { decimal: 0 }, margin_ratio_per_thousand: '99%' },
        ],
      },
    })

    expect(screen.getByText(/high cost per block/)).toBeInTheDocument()
  })

  test('goes back from the review, and closes the password sheet', () => {
    renderScreen()

    fireEvent.click(screen.getByTestId('review-confirm'))
    expect(screen.getByTestId('btc-password-sheet')).toBeInTheDocument()
    fireEvent.click(
      within(screen.getByTestId('btc-password-sheet')).getByRole('button', {
        name: 'Cancel',
      }),
    )
    expect(screen.queryByTestId('btc-password-sheet')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('review-decline'))
    expect(location.pathname).toBe('/dashboard')
  })

  test('asks for the password before anything else', async () => {
    renderScreen()
    await send('')

    expect(screen.getByTestId('review-error')).toHaveTextContent(
      'Password must be set.',
    )
    expect(BTCTransaction.calculateBtcTransactionFee).not.toHaveBeenCalled()
  })

  test('stays open while it sends', async () => {
    let finish
    Electrum.broadcastTransaction.mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    )
    renderScreen()
    fireEvent.click(screen.getByTestId('review-confirm'))
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'password' },
    })
    fireEvent.click(screen.getByTestId('review-send'))

    await waitFor(() =>
      expect(screen.getByTestId('review-send')).toHaveTextContent('Sending…'),
    )
    fireEvent.click(document.querySelector('.backdrop'))
    expect(screen.getByTestId('btc-password-sheet')).toBeInTheDocument()

    await act(async () => finish('{"txid":"late-txid"}'))
    expect(await screen.findByTestId('sent-screen')).toBeInTheDocument()
  })

  test('leads from the sent screen to the transaction or back home', async () => {
    renderScreen()
    await send()

    expect(screen.getByTestId('sent-screen')).toHaveTextContent(
      '0.0007 BTC is on its way to tb1qrec…ient.',
    )
    fireEvent.click(screen.getByTestId('sent-view'))
    expect(location.pathname).toBe('/transaction/Bitcoin/confirmed-txid')
  })

  test('goes home from the sent screen', async () => {
    renderScreen()
    await send()

    await act(async () => {
      fireEvent.click(screen.getByTestId('sent-back'))
    })
    expect(location.pathname).toBe('/dashboard')
  })

  describe('with a passkey', () => {
    const KEYS = { btcAddressData: {}, btcHDWallet: {} }

    const openPasskeySheet = async () => {
      renderScreen()
      await act(async () => {})
      openSheet()
    }

    const title = (name) => screen.getByRole('heading', { name })

    const reopenSheet = () => {
      fireEvent.click(
        within(screen.getByTestId('btc-password-sheet')).getByRole('button', {
          name: 'Cancel',
        }),
      )
      openSheet()
    }

    beforeEach(() => {
      Account.hasPasskey.mockResolvedValue(true)
      Account.unlockAccountWithPasskey.mockResolvedValue({
        btcPrivateKeys: KEYS,
      })
    })

    test('confirms with the device, without a password', async () => {
      await openPasskeySheet()

      expect(title('Confirm with this device')).toBeInTheDocument()
      expect(screen.getByTestId('passkey-hint')).toBeInTheDocument()
      expect(
        screen.queryByPlaceholderText('Enter your password'),
      ).not.toBeInTheDocument()

      await submit()

      expect(Account.unlockAccountWithPasskey).toHaveBeenCalledWith(
        'btc-confirm-test-account',
        { wallets: ['btc'] },
      )
      expect(Account.unlockAccount).not.toHaveBeenCalled()
      expect(BTCTransaction.buildTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ root: KEYS }),
      )
      expect(await screen.findByTestId('sent-screen')).toBeInTheDocument()
    })

    test('falls back to the password when the device says no', async () => {
      Account.unlockAccountWithPasskey.mockRejectedValue(
        new Error('NotAllowedError'),
      )
      await openPasskeySheet()
      await submit()

      expect(screen.getByTestId('review-error')).toHaveTextContent(
        'Passkey unlock failed — use your password instead.',
      )
      expect(title('Confirm with your password')).toBeInTheDocument()
      expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
      expect(screen.getByTestId('review-send')).toHaveTextContent('Send')

      typePassword('typed')
      await submit()

      expect(Account.unlockAccount).toHaveBeenCalledWith(
        'btc-confirm-test-account',
        'typed',
        { wallets: ['btc'] },
      )
      expect(Account.unlockAccountWithPasskey).toHaveBeenCalledTimes(1)
      expect(await screen.findByTestId('sent-screen')).toBeInTheDocument()
    })

    test('takes the password when asked to', async () => {
      BTCTransaction.calculateBtcTransactionFee.mockResolvedValueOnce(1)
      await openPasskeySheet()
      await submit()
      expect(screen.getByTestId('review-error')).toHaveTextContent(
        'Fee changed since approval.',
      )
      expect(screen.getByTestId('passkey-hint')).toBeInTheDocument()

      fireEvent.click(screen.getByTestId('use-password'))

      expect(screen.getByTestId('review-error')).toBeEmptyDOMElement()
      expect(title('Confirm with your password')).toBeInTheDocument()

      await submit()
      expect(screen.getByTestId('review-error')).toHaveTextContent(
        'Password must be set.',
      )

      typePassword('typed')
      await submit()

      expect(Account.unlockAccountWithPasskey).not.toHaveBeenCalled()
      expect(Account.unlockAccount).toHaveBeenCalledWith(
        'btc-confirm-test-account',
        'typed',
        { wallets: ['btc'] },
      )
    })

    test('asks the device again once the sheet is opened again', async () => {
      Account.unlockAccountWithPasskey.mockRejectedValueOnce(new Error('no'))
      await openPasskeySheet()
      await submit()
      expect(
        screen.getByPlaceholderText('Enter your password'),
      ).toBeInTheDocument()

      reopenSheet()

      expect(screen.getByTestId('passkey-hint')).toBeInTheDocument()
      expect(screen.getByTestId('review-error')).toBeEmptyDOMElement()
      await submit()
      expect(await screen.findByTestId('sent-screen')).toBeInTheDocument()
    })
  })

  test('forgets a passkey answer that comes after it closed', async () => {
    let answer
    Account.hasPasskey.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    )
    const { unmount } = renderScreen()
    unmount()
    await act(async () => answer(true))
    expect(Account.unlockAccountWithPasskey).not.toHaveBeenCalled()
  })

  test.each([
    [{ address: '' }, 'Incorrect password'],
    [{ wrongPassword: true }, 'Incorrect password'],
    [{ code: 'WRONG_PASSWORD' }, 'Incorrect password'],
    [{ name: '' }, 'Incorrect password'],
    [new Error('Broadcast refused'), 'Broadcast refused'],
    [{}, 'Transaction failed'],
  ])('says what went wrong: %p', async (failure, message) => {
    Account.unlockAccount.mockRejectedValue(failure)
    renderScreen()
    await send()

    expect(screen.getByTestId('review-error')).toHaveTextContent(message)
    expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
  })

  test('closes the sheet when the balance cannot cover it', async () => {
    Account.unlockAccount.mockRejectedValue('Invalid amount')
    renderScreen()
    await send()

    expect(screen.queryByTestId('btc-password-sheet')).not.toBeInTheDocument()
  })

  test.each([
    [{ changeAddress: 'tb1qunused' }, undefined, 'tb1qunused'],
    [{}, ['tb1qowned'], 'tb1qowned'],
    [{}, [{ address: 'tb1qfield' }], 'tb1qfield'],
    [{}, [{ tb1qkey: {} }], 'tb1qkey'],
  ])('sends the change to the wallet', async (unused, change, expected) => {
    renderScreen({
      bitcoin: {
        btcUtxos: approvedUtxos,
        unusedAddresses: unused,
        fetchAllData: undefined,
      },
      account: {
        accountID: 'btc-confirm-test-account',
        addresses: change && {
          btcAddresses: {
            btcReceivingAddresses: [],
            btcChangeAddresses: change,
          },
        },
      },
    })
    await send()

    expect(BTCTransaction.buildTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ changeAddress: expected }),
    )
  })

  test('refuses to send without a change address', async () => {
    renderScreen({
      bitcoin: { btcUtxos: approvedUtxos, unusedAddresses: undefined },
      account: { accountID: 'btc-confirm-test-account', addresses: {} },
    })
    await send()

    expect(screen.getByTestId('review-error')).toHaveTextContent(
      'Missing BTC change address',
    )
    expect(Electrum.broadcastTransaction).not.toHaveBeenCalled()
  })

  test('refuses a change entry it cannot read', async () => {
    renderScreen({
      bitcoin: { btcUtxos: approvedUtxos, unusedAddresses: {} },
      account: {
        accountID: 'btc-confirm-test-account',
        addresses: {
          btcAddresses: { btcChangeAddresses: [{}], btcReceivingAddresses: [] },
        },
      },
    })
    await send()

    expect(screen.getByTestId('review-error')).toHaveTextContent(
      'Missing BTC change address',
    )
  })

  test('totals nothing for a state that names no amount or fee', () => {
    renderScreen({ state: { address: 'tb1qrecipient' } })
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent(
      '0 ML',
    )
  })

  test('leaves for home without a payment to confirm', () => {
    renderScreen({ state: null })
    expect(location.pathname).toBe('/dashboard')
  })
})
