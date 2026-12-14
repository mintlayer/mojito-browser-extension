import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { AccountContext } from '@Contexts'
import { Account } from '@Entities'
import SetAccountPasswordPage from './SetAccountPassword'

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: {
    hasPasskey: jest.fn(),
    unlockAccount: jest.fn(),
    unlockAccountWithPasskey: jest.fn(),
  },
  AccountHelpers: {},
}))

const mockedHasPasskey = Account.hasPasskey as jest.Mock
const mockedUnlock = Account.unlockAccount as jest.Mock
const mockedUnlockWithPasskey = Account.unlockAccountWithPasskey as jest.Mock

const CHOSEN = { id: 7, name: 'Savings' }
const ADDRESSES = { mlAddresses: {} }

const Where = () => {
  const { pathname, state } = useLocation()
  return <p data-testid="where">{`${pathname} ${JSON.stringify(state)}`}</p>
}

const where = () => screen.getByTestId('where').textContent

const renderLock = ({
  chosen = CHOSEN as { id?: number; name: string },
  openAccountID = 3 as number | null,
  nextAfterUnlock = undefined as
    { route: string; state?: Record<string, unknown> } | undefined,
} = {}) => {
  const setWalletInfo = jest.fn()
  const utils = render(
    <AccountContext.Provider
      value={{ accountID: openAccountID, setWalletInfo }}
    >
      <MemoryRouter
        initialEntries={[
          { pathname: '/set-account-password', state: { account: chosen } },
        ]}
      >
        <Routes>
          <Route
            path="/set-account-password"
            element={
              <SetAccountPasswordPage nextAfterUnlock={nextAfterUnlock} />
            }
          />
          <Route
            path="*"
            element={<Where />}
          />
        </Routes>
      </MemoryRouter>
    </AccountContext.Provider>,
  )
  return { ...utils, setWalletInfo }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockedHasPasskey.mockResolvedValue(false)
  mockedUnlock.mockResolvedValue({ addresses: ADDRESSES })
  mockedUnlockWithPasskey.mockResolvedValue({ addresses: ADDRESSES })
})

test('asks the passkey of the wallet chosen on the list, not of the open one', async () => {
  mockedHasPasskey.mockImplementation(async (id) => id === CHOSEN.id)
  const { setWalletInfo } = renderLock()
  await act(async () => {})

  expect(mockedHasPasskey).toHaveBeenCalledWith(CHOSEN.id)
  expect(mockedHasPasskey).not.toHaveBeenCalledWith(3)
  expect(mockedUnlockWithPasskey).toHaveBeenCalledWith(CHOSEN.id)
  expect(setWalletInfo).toHaveBeenCalledWith(ADDRESSES, CHOSEN.id, 'Savings')
  expect(where()).toBe('/dashboard null')
})

test('offers the passkey in a freshly opened window with no open wallet', async () => {
  mockedHasPasskey.mockResolvedValue(true)
  mockedUnlockWithPasskey.mockRejectedValueOnce(new Error('NotAllowedError'))
  renderLock({ openAccountID: null })
  await act(async () => {})

  expect(screen.getByTestId('lock-notice')).toHaveTextContent(
    'Passkey unlock failed — enter your password',
  )
  await act(async () => {
    fireEvent.click(screen.getByTestId('passkey-unlock-retry'))
  })

  expect(mockedUnlockWithPasskey).toHaveBeenCalledTimes(2)
  expect(where()).toBe('/dashboard null')
})

test('keeps to the password for a wallet without a passkey', async () => {
  const { setWalletInfo } = renderLock()
  await act(async () => {})

  expect(mockedUnlockWithPasskey).not.toHaveBeenCalled()
  expect(screen.queryByTestId('passkey-unlock-retry')).not.toBeInTheDocument()
  expect(screen.getByText('Savings')).toBeInTheDocument()

  fireEvent.change(screen.getByTestId('input'), {
    target: { value: 'secret' },
  })
  await act(async () => {
    fireEvent.click(screen.getByTestId('login-password-submit'))
  })

  expect(mockedUnlock).toHaveBeenCalledWith(CHOSEN.id, 'secret')
  expect(setWalletInfo).toHaveBeenCalledWith(ADDRESSES, CHOSEN.id, 'Savings')
  expect(where()).toBe('/dashboard null')
})

test('goes on to the request that waited for the unlock', async () => {
  mockedHasPasskey.mockResolvedValue(true)
  renderLock({
    nextAfterUnlock: { route: '/connect', state: { origin: 'dapp.test' } },
  })
  await act(async () => {})

  expect(where()).toBe('/connect {"origin":"dapp.test"}')
})

test('does not ask for a passkey without a chosen wallet id', async () => {
  renderLock({ chosen: { name: 'Nameless' } })
  await act(async () => {})

  expect(mockedHasPasskey).not.toHaveBeenCalled()
})
