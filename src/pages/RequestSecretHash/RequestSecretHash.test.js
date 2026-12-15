import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

import { AccountContext, SettingsContext } from '@Contexts'
import { Account } from '@Entities'
import { sendPopupResponse } from '@Browser'
import { Secret } from '@Helpers'

import RequestSecretHashPage from './RequestSecretHash'

jest.mock('@Browser', () => ({
  __esModule: true,
  Browser: {},
  sendPopupResponse: jest.fn(),
}))

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: { saveProvidedHtlsSecret: jest.fn() },
}))

const request = {
  origin: 'https://swap.example',
  requestId: 'secret-1',
  network: 'testnet',
  action: 'requestSecretHash',
  data: {},
}

const renderPage = ({ state = { request }, network = 'testnet' } = {}) =>
  render(
    <AccountContext.Provider value={{ accountID: 'account-1' }}>
      <SettingsContext.Provider value={{ networkType: network }}>
        <MemoryRouter
          initialEntries={[
            { pathname: '/wallet/Mintlayer/request-secret', state },
          ]}
        >
          <Routes>
            <Route
              path="/wallet/:coinType/request-secret"
              element={<RequestSecretHashPage />}
            />
          </Routes>
        </MemoryRouter>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

const confirmWith = async (password) => {
  fireEvent.click(screen.getByTestId('secret-confirm'))
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
    target: { value: password },
  })
  await act(async () => {
    fireEvent.click(screen.getByTestId('secret-send'))
  })
}

const hashOf = (secretHex) =>
  Secret.secretToHex(Secret.generateSecretHash(Secret.hexToSecret(secretHex)))

beforeEach(() => {
  jest.clearAllMocks()
})

test('names the site and says what it asks for', () => {
  renderPage()

  expect(
    screen.getByRole('heading', { name: 'swap.example' }),
  ).toBeInTheDocument()
  expect(screen.getByText('asks for a secret for a swap.')).toBeVisible()
  expect(screen.getByTestId('security-note')).toHaveTextContent(
    'The site gets only its hash',
  )
})

test('makes a secret, keeps it under its hash and gives the site only the hash', async () => {
  Account.saveProvidedHtlsSecret.mockResolvedValue(undefined)
  renderPage()

  await confirmWith('wallet-password')

  expect(Account.saveProvidedHtlsSecret).toHaveBeenCalledTimes(1)
  const [{ accountId, password, data }] =
    Account.saveProvidedHtlsSecret.mock.calls[0]
  expect(accountId).toBe('account-1')
  expect(password).toBe('wallet-password')
  expect(data.secret).toMatch(/^[0-9a-f]{64}$/)
  expect(data.hash).toBe(hashOf(data.secret))
  expect(data.txHash).toBeNull()
  expect(sendPopupResponse).toHaveBeenCalledWith({
    method: 'requestSecretHash_approve',
    requestId: 'secret-1',
    origin: 'https://swap.example',
    result: { hex: data.hash, string: null },
  })
  expect(JSON.stringify(sendPopupResponse.mock.calls)).not.toContain(
    data.secret,
  )
})

test('says so when the secret cannot be kept, and answers nothing yet', async () => {
  Account.saveProvidedHtlsSecret.mockRejectedValue('Invalid password')
  renderPage()

  await confirmWith('wrong')

  expect(screen.getByTestId('secret-error')).toHaveTextContent(
    'Could not keep the secret. Check your password and try again.',
  )
  expect(screen.getByTestId('secret-send')).toHaveTextContent('Confirm')
  expect(sendPopupResponse).not.toHaveBeenCalled()
})

test('stays open while it makes the secret', async () => {
  let finish
  Account.saveProvidedHtlsSecret.mockImplementation(
    () => new Promise((resolve) => (finish = resolve)),
  )
  renderPage()

  await confirmWith('wallet-password')
  expect(screen.getByTestId('secret-send')).toHaveTextContent('Making…')
  fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent.click(screen.getByTestId('secret-send'))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(Account.saveProvidedHtlsSecret).toHaveBeenCalledTimes(1)

  await act(async () => finish())
  expect(sendPopupResponse).toHaveBeenCalledTimes(1)
})

test('forgets the password when the sheet is cancelled', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('secret-confirm'))
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
    target: { value: 'wallet-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('secret-confirm'))
  expect(screen.getByPlaceholderText('Enter your password')).toHaveValue('')
  expect(screen.getByTestId('secret-send')).toBeDisabled()
})

test('tells the site when the user rejects', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('secret-decline'))

  expect(sendPopupResponse).toHaveBeenCalledWith({
    method: 'requestSecretHash_reject',
    requestId: 'secret-1',
    origin: 'https://swap.example',
    error: 'Secret request rejected',
  })
})

test.each([
  [
    'testnet',
    "Wrong network: this site was connected on 'testnet' but the wallet is now on 'mainnet'. Switch the wallet network or reconnect the site.",
  ],
  [
    undefined,
    'This site was connected before the wallet recorded its network. Reconnect the site and approve again.',
  ],
])(
  'keeps no secret for a site connected on another network (%s)',
  async (granted, message) => {
    renderPage({
      state: { request: { ...request, network: granted } },
      network: 'mainnet',
    })

    await confirmWith('wallet-password')

    expect(Account.saveProvidedHtlsSecret).not.toHaveBeenCalled()
    expect(sendPopupResponse).toHaveBeenCalledWith({
      method: 'requestSecretHash_reject',
      requestId: 'secret-1',
      origin: 'https://swap.example',
      error: { code: 'WRONG_NETWORK', message },
    })
  },
)

test('offers nothing to approve without a request', () => {
  renderPage({ state: null })

  expect(
    screen.getByRole('heading', { name: 'Unknown website' }),
  ).toBeInTheDocument()
  expect(screen.getByTestId('secret-confirm')).toBeDisabled()
})
