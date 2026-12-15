import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { Account } from '@Entities'
import { ML } from '@Cryptos'
import { Mintlayer } from '@APIs'
import { SignTransaction as SignTxHelpers } from '@Helpers'
import { LocalStorageService } from '@Storage'

import SignTransactionPage from './SignInternalTransaction'

jest.mock('@Entities', () => ({
  Account: {
    hasPasskey: jest.fn(),
    unlockAccount: jest.fn(),
    unlockAccountWithPasskey: jest.fn(),
  },
}))

jest.mock('@Cryptos', () => ({
  ML: { getWalletPrivKeysList: jest.fn() },
}))

jest.mock('@APIs', () => ({
  Mintlayer: { broadcastTransaction: jest.fn(), getOrderById: jest.fn() },
}))

jest.mock('../../utils/Helpers/ML/SignTransaction', () => ({
  ...jest.requireActual('../../utils/Helpers/ML/SignTransaction'),
  getTransactionBINrepresentation: jest.fn(),
  getTransactionHEX: jest.fn(),
}))

jest.mock('@ContainerComponents', () => ({
  SignTransaction: {
    TransactionSummary: (props) => mockSummary(props),
    InternalTransactionPreview: () => null,
    JsonPreview: () => null,
  },
}))

jest.mock('../../services/Crypto/Mintlayer/@mintlayerlib-js', () => ({
  Network: { Mainnet: 'mainnet-net', Testnet: 'testnet-net' },
}))

const TXID = 'a6a3d270fa33eb7fca6f6d2f56c0c3c431f9cad51b2a7881208b5e8f4ec12dcf'
const RECIPIENT = 'tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf'
const INPUTS = [
  {
    input: { input_type: 'UTXO', index: 1, source_id: 'src' },
    utxo: {
      type: 'Transfer',
      destination: 'r1',
      value: {
        type: 'TokenV1',
        token_id: 'tkn',
        amount: { atoms: '150', decimal: '1.5' },
      },
    },
  },
  {
    input: { input_type: 'UTXO', index: 2, source_id: 'src' },
    utxo: {
      type: 'Transfer',
      destination: 'c1',
      value: { type: 'Coin', amount: { atoms: '20000000007' } },
    },
  },
  { input: { input_type: 'Account', command: 'Other' } },
]
const SPENT = [
  { source_id: 'src', index: 1 },
  { source_id: 'src', index: 2 },
]
const notes = () => JSON.parse(localStorage.getItem('ml_pending_transactions'))
const mockSummary = jest.fn(() => <div data-testid="summary" />)

const JSON_REPRESENTATION = {
  inputs: INPUTS,
  fee: { atoms: '20000000000', decimal: '0.2' },
  outputs: [
    {
      type: 'Transfer',
      destination: RECIPIENT,
      value: {
        type: 'TokenV1',
        token_id: 'tkn',
        amount: { atoms: '150', decimal: '1.5' },
      },
    },
    {
      type: 'Transfer',
      destination: 'c1',
      value: { type: 'Coin', amount: { atoms: '7', decimal: '0.00000000007' } },
    },
  ],
}
const stateOf = (JSONRepresentation) => ({
  request: { data: { txData: { JSONRepresentation } } },
})
const STATE = stateOf(JSON_REPRESENTATION)

let location
const Where = () => {
  location = useLocation()
  return null
}

const renderPage = ({
  state = STATE,
  network = 'testnet',
  mintlayer = {},
  account = {},
} = {}) =>
  render(
    <AccountContext.Provider
      value={{
        accountID: 7,
        addresses: {
          mlAddresses: {
            mlReceivingAddresses: ['r1'],
            mlChangeAddresses: ['c1'],
          },
        },
        ...account,
      }}
    >
      <SettingsContext.Provider value={{ networkType: network }}>
        <MintlayerContext.Provider
          value={{
            fetchAllData: jest.fn(),
            fetchDelegations: jest.fn(),
            currentHeight: 1000,
            tokenBalances: {},
            tokenMap: { tkn: 'LAZY' },
            allNetworkTokensData: [{ token_id: 'tkn', number_of_decimals: 2 }],
            ...mintlayer,
          }}
        >
          <MemoryRouter
            initialEntries={[
              '/dashboard',
              { pathname: '/wallet/Mintlayer/sign', state },
            ]}
            initialIndex={1}
          >
            <Routes>
              <Route
                path="/wallet/Mintlayer/sign"
                element={<SignTransactionPage />}
              />
              <Route
                path="*"
                element={<Where />}
              />
            </Routes>
          </MemoryRouter>
        </MintlayerContext.Provider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

const sheet = () => screen.getByTestId('ml-password-sheet')
const error = () => screen.getByTestId('review-error')

const send = async (password = 'secret') => {
  fireEvent.click(screen.getByTestId('review-confirm'))
  if (password) {
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: password },
    })
  }
  await act(async () => {
    fireEvent.click(screen.getByTestId('review-send'))
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Date, 'now').mockReturnValue(5000)
  localStorage.clear()
  Account.hasPasskey.mockResolvedValue(false)
  Account.unlockAccount.mockResolvedValue({
    mlPrivKeys: { mlMainnetPrivateKey: 'main', mlTestnetPrivateKey: 'test' },
  })
  Account.unlockAccountWithPasskey.mockResolvedValue({
    mlPrivKeys: { mlMainnetPrivateKey: 'main', mlTestnetPrivateKey: 'test' },
  })
  ML.getWalletPrivKeysList.mockReturnValue({
    mlReceivingPrivKeys: { r1: 'k1' },
    mlChangePrivKeys: { c1: 'k2' },
  })
  SignTxHelpers.getTransactionBINrepresentation.mockReturnValue('bin')
  SignTxHelpers.getTransactionHEX.mockReturnValue('hex')
  Mintlayer.broadcastTransaction.mockResolvedValue(
    JSON.stringify({ tx_id: TXID }),
  )
})

test('reviews the transaction with the summary and asks to confirm', () => {
  renderPage()

  expect(screen.getByRole('heading', { name: 'Review' })).toBeVisible()
  expect(screen.getByTestId('summary')).toBeInTheDocument()
  expect(screen.getByTestId('review-confirm')).toHaveTextContent(
    'Confirm & send',
  )
})

test('hands the summary the fee the wallet built the transaction with', () => {
  renderPage()

  expect(mockSummary.mock.lastCall[0].walletFee).toBe('0.2')
})

test('withholds a built fee whose label does not match its atoms', () => {
  renderPage({
    state: stateOf({
      ...JSON_REPRESENTATION,
      fee: { atoms: '1', decimal: '0.2' },
    }),
  })

  expect(mockSummary).toHaveBeenCalled()
  expect(mockSummary.mock.lastCall[0].walletFee).toBeUndefined()
})

test('has no built fee to hand over without one', () => {
  renderPage({ state: stateOf({ ...JSON_REPRESENTATION, fee: undefined }) })

  expect(mockSummary).toHaveBeenCalled()
  expect(mockSummary.mock.lastCall[0].walletFee).toBeUndefined()
})

test('signs with the password, sends, keeps a note of it and says so', async () => {
  const fetchAllData = jest.fn()
  const fetchDelegations = jest.fn()
  renderPage({ mintlayer: { fetchAllData, fetchDelegations } })
  await send()

  expect(Account.unlockAccount).toHaveBeenCalledWith(7, 'secret', {
    wallets: ['ml'],
  })
  expect(SignTxHelpers.getTransactionBINrepresentation).toHaveBeenCalledWith(
    JSON_REPRESENTATION,
    'testnet-net',
    1000n,
  )
  expect(ML.getWalletPrivKeysList).toHaveBeenCalledWith('test', 'testnet', [
    'r1',
    'c1',
  ])
  expect(SignTxHelpers.getTransactionHEX).toHaveBeenCalledWith(
    {
      transactionBINrepresentation: 'bin',
      transactionJSONrepresentation: JSON_REPRESENTATION,
      addressesPrivateKeys: { r1: 'k1', c1: 'k2' },
    },
    'testnet-net',
    1000n,
    { pool_info: {}, order_info: {} },
  )
  expect(Mintlayer.broadcastTransaction).toHaveBeenCalledWith('hex')
  expect(fetchAllData).toHaveBeenCalled()
  expect(fetchDelegations).toHaveBeenCalled()

  expect(screen.getByTestId('sent-screen')).toHaveTextContent(
    '1.5 LAZY is on its way to tmt1q8k…u0cf.',
  )
  expect(notes()).toEqual([
    {
      accountId: '7',
      network: 'testnet',
      txid: TXID,
      at: 5000,
      kind: 'sent',
      to: RECIPIENT,
      asset: 'tkn',
      atoms: '150',
      decimals: 2,
      fee: '20000000000',
      spent: SPENT,
    },
  ])

  fireEvent.click(screen.getByTestId('sent-view'))
  expect(location.pathname).toBe(`/transaction/Mintlayer/${TXID}`)
})

test('goes home from the sent screen', async () => {
  renderPage()
  await send()

  fireEvent.click(screen.getByTestId('sent-back'))
  expect(location.pathname).toBe('/dashboard')
})

test('waits for the chain height before it lets anything be signed', () => {
  renderPage({ mintlayer: { currentHeight: 0 } })

  const confirm = screen.getByTestId('review-confirm')
  expect(confirm).toBeDisabled()
  expect(confirm).toHaveTextContent('Waiting for the network…')
  fireEvent.click(confirm)
  expect(screen.queryByTestId('ml-password-sheet')).not.toBeInTheDocument()
})

test('signs mainnet with the mainnet key', async () => {
  renderPage({ network: 'mainnet', mintlayer: { currentHeight: 2000 } })
  await send()

  expect(SignTxHelpers.getTransactionBINrepresentation).toHaveBeenCalledWith(
    JSON_REPRESENTATION,
    'mainnet-net',
    2000n,
  )
  expect(ML.getWalletPrivKeysList).toHaveBeenCalledWith(
    'main',
    'mainnet',
    expect.any(Array),
  )
})

test('says only that a transaction paying no one else is on its way', async () => {
  renderPage({
    state: stateOf({ inputs: INPUTS, outputs: [] }),
  })
  await send()

  expect(screen.getByTestId('sent-screen')).toHaveTextContent(
    'Your transaction is on its way to the network.',
  )
})

test('notes a transaction that pays no one else as well', async () => {
  renderPage({
    state: stateOf({ inputs: INPUTS, outputs: [] }),
  })
  await send()

  expect(notes()).toEqual([
    expect.objectContaining({
      txid: TXID,
      to: null,
      fee: '20000000007',
      spent: SPENT,
    }),
  ])
})

test('notes the fee the transaction pays, not the one it declares', async () => {
  renderPage({
    state: stateOf({ ...JSON_REPRESENTATION, fee: { atoms: '1' } }),
  })
  await send()

  expect(notes()).toEqual([expect.objectContaining({ fee: '20000000000' })])
})

test('notes a delegation it makes on the network it was made on', async () => {
  renderPage({
    network: 'mainnet',
    state: stateOf({
      inputs: INPUTS.slice(1),
      outputs: [
        { type: 'CreateDelegationId', pool_id: 'mpool1x', destination: 'r1' },
        {
          type: 'Transfer',
          destination: 'c1',
          value: { type: 'Coin', amount: { atoms: '7' } },
        },
      ],
    }),
  })
  await send()

  expect(notes()).toEqual([
    expect.objectContaining({
      network: 'mainnet',
      kind: 'delegation-created',
      to: 'mpool1x',
      asset: 'ml',
      atoms: '0',
    }),
  ])
})

test('keeps no note of a transaction the network turned down', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  Mintlayer.broadcastTransaction.mockRejectedValue(new Error('refused'))
  renderPage()
  await send()

  expect(error()).toHaveTextContent('refused')
  expect(localStorage.getItem('ml_pending_transactions')).toBeNull()
  console.error.mockRestore()
})

test('still says sent when the note cannot be written', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const write = jest
    .spyOn(LocalStorageService, 'setItem')
    .mockImplementationOnce(() => {
      throw new Error('quota')
    })
  renderPage()
  await send()

  expect(screen.getByTestId('sent-screen')).toBeInTheDocument()
  expect(console.error).toHaveBeenCalledWith(
    'Failed to note the transaction on its way:',
    new Error('quota'),
  )
  write.mockRestore()
  console.error.mockRestore()
})

test('reads the order a fill or close acts on before signing', async () => {
  Mintlayer.getOrderById.mockResolvedValue(
    JSON.stringify({
      ask_currency: { type: 'Coin' },
      give_currency: { type: 'Token', token_id: 'tkn' },
      initially_asked: { atoms: '10' },
      initially_given: { atoms: '20' },
      ask_balance: { atoms: '3' },
      give_balance: { atoms: '4' },
    }),
  )
  const json = {
    ...JSON_REPRESENTATION,
    inputs: [{ input: { command: 'FillOrder', order_id: 'ord' } }],
  }
  renderPage({
    state: { request: { data: { txData: { JSONRepresentation: json } } } },
  })
  await send()

  expect(SignTxHelpers.getTransactionHEX).toHaveBeenCalledWith(
    expect.anything(),
    'testnet-net',
    1000n,
    {
      pool_info: {},
      order_info: {
        ord: {
          initially_asked: { coins: { atoms: '10' } },
          initially_given: {
            tokens: { token_id: 'tkn', amount: { atoms: '20' } },
          },
          ask_balance: { atoms: '3' },
          give_balance: { atoms: '4' },
        },
      },
    },
  )
})

test('reads an order that asks a token and gives coins', async () => {
  Mintlayer.getOrderById.mockResolvedValue(
    JSON.stringify({
      ask_currency: { type: 'Token', token_id: 'tkn' },
      give_currency: { type: 'Coin' },
      initially_asked: { atoms: '1' },
      initially_given: { atoms: '2' },
      ask_balance: { atoms: '0' },
      give_balance: { atoms: '0' },
    }),
  )
  const json = {
    ...JSON_REPRESENTATION,
    inputs: [{ input: { command: 'ConcludeOrder', order_id: 'ord' } }],
  }
  renderPage({
    state: { request: { data: { txData: { JSONRepresentation: json } } } },
  })
  await send()

  const [, , , { order_info: orderInfo }] =
    SignTxHelpers.getTransactionHEX.mock.calls[0]
  expect(orderInfo.ord.initially_asked).toEqual({
    tokens: { token_id: 'tkn', amount: { atoms: '1' } },
  })
  expect(orderInfo.ord.initially_given).toEqual({ coins: { atoms: '2' } })
})

test('says when the password is wrong', async () => {
  Account.unlockAccount.mockRejectedValue(new Error('bad'))
  renderPage()
  await send()

  expect(error()).toHaveTextContent('Incorrect password')
  expect(Mintlayer.broadcastTransaction).not.toHaveBeenCalled()
})

test('says why a send failed', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const refused = new Error('Refused')
  Mintlayer.broadcastTransaction.mockRejectedValue(refused)
  renderPage()
  await send()

  expect(error()).toHaveTextContent('Refused')
  expect(sheet()).toBeInTheDocument()
  expect(console.error).toHaveBeenCalledWith(refused)
  console.error.mockRestore()
})

describe('with a passkey', () => {
  beforeEach(() => {
    Account.hasPasskey.mockResolvedValue(true)
  })

  test('confirms with the device', async () => {
    renderPage()
    await act(async () => {})
    fireEvent.click(screen.getByTestId('review-confirm'))

    expect(
      screen.getByText('Use biometrics or your screen lock.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByPlaceholderText('Enter your password'),
    ).not.toBeInTheDocument()
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-send'))
    })

    expect(Account.unlockAccountWithPasskey).toHaveBeenCalledWith(7, {
      wallets: ['ml'],
    })
    expect(screen.getByTestId('sent-screen')).toBeInTheDocument()
  })

  test('falls back to the password when the device says no', async () => {
    Account.unlockAccountWithPasskey.mockRejectedValue(new Error('cancelled'))
    renderPage()
    await act(async () => {})
    fireEvent.click(screen.getByTestId('review-confirm'))
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-send'))
    })

    expect(error()).toHaveTextContent(
      'Passkey unlock failed — use your password instead.',
    )
    expect(screen.getByPlaceholderText('Enter your password')).toBeVisible()

    await send()
    expect(Account.unlockAccount).toHaveBeenCalledWith(7, 'secret', {
      wallets: ['ml'],
    })
  })

  test('asks the device again once the sheet is opened again', async () => {
    Account.unlockAccountWithPasskey.mockRejectedValueOnce(new Error('no'))
    renderPage()
    await act(async () => {})
    fireEvent.click(screen.getByTestId('review-confirm'))
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-send'))
    })
    expect(screen.getByPlaceholderText('Enter your password')).toBeVisible()

    fireEvent.click(within(sheet()).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByTestId('review-confirm'))

    expect(
      screen.getByRole('heading', { name: 'Confirm with this device' }),
    ).toBeInTheDocument()
    expect(error()).toBeEmptyDOMElement()
  })

  test('takes the password when asked to', async () => {
    renderPage()
    await act(async () => {})
    fireEvent.click(screen.getByTestId('review-confirm'))

    fireEvent.click(screen.getByTestId('use-password'))

    expect(
      screen.getByRole('heading', { name: 'Confirm with your password' }),
    ).toBeInTheDocument()
    expect(error()).toBeEmptyDOMElement()
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
      target: { value: 'typed' },
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-send'))
    })

    expect(Account.unlockAccountWithPasskey).not.toHaveBeenCalled()
    expect(Account.unlockAccount).toHaveBeenCalledWith(7, 'typed', {
      wallets: ['ml'],
    })
  })
})

test('forgets a passkey answer that comes after it closed', async () => {
  let answer
  Account.hasPasskey.mockReturnValue(
    new Promise((resolve) => (answer = resolve)),
  )
  const { unmount } = renderPage()
  unmount()
  await act(async () => answer(true))
  expect(Account.hasPasskey).toHaveBeenCalledWith(7)
})

test('asks nothing of a passkey without an account', () => {
  renderPage({ account: { accountID: undefined } })
  expect(Account.hasPasskey).not.toHaveBeenCalled()
})

test('stays open while it sends', async () => {
  let finish
  Mintlayer.broadcastTransaction.mockReturnValueOnce(
    new Promise((resolve) => (finish = resolve)),
  )
  renderPage()
  fireEvent.click(screen.getByTestId('review-confirm'))
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
    target: { value: 'secret' },
  })
  fireEvent.click(screen.getByTestId('review-send'))

  await act(async () => {})
  expect(screen.getByTestId('review-send')).toHaveTextContent('Sending…')
  fireEvent.click(document.querySelector('.backdrop'))
  expect(sheet()).toBeInTheDocument()

  await act(async () => finish(JSON.stringify({ tx_id: TXID })))
  expect(screen.getByTestId('sent-screen')).toBeInTheDocument()
})

test('cancels the password and declines the transaction', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('review-confirm'))
  fireEvent.click(within(sheet()).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByTestId('ml-password-sheet')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('review-decline'))
  expect(location.pathname).toBe('/dashboard')
})

test('has nothing to sign without a transaction', () => {
  renderPage({ state: null })

  expect(screen.getByText('No pending transaction to sign.')).toBeVisible()
  expect(screen.getByTestId('review-confirm')).toBeDisabled()
})

test('offers the sample transactions while developing', async () => {
  const env = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  renderPage({ state: null })
  await act(async () => {})

  expect(screen.getByTestId('summary')).toBeInTheDocument()
  fireEvent.click(screen.getByTitle('fillorder'))
  expect(screen.getByTitle('fillorder')).toHaveAttribute('aria-pressed', 'true')
  process.env.NODE_ENV = env
})
