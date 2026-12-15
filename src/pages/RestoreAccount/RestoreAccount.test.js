import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext } from '@Contexts'
import { Account } from '@Entities'

import RestoreAccountPage from './RestoreAccount.tsx'

jest.mock('@Entities', () => ({
  Account: {
    saveAccount: jest.fn(),
    unlockAccount: jest.fn(),
    restoreAccountFromJSON: jest.fn(),
  },
}))

const PHRASE =
  'pave defy issue grant pear balance mad scatter summer weasel spend metal'
const PASSWORD = 'Mojito-Wallet1'

let location
let setWalletInfo

const Where = () => {
  location = useLocation()
  return null
}

const BackButton = () => {
  const { customBackAction } = React.useContext(AccountContext)
  return (
    <button
      data-testid="back-button"
      onClick={() => customBackAction && customBackAction()}
    />
  )
}

const Provider = ({ children }) => {
  const [customBackAction, setCustomBackAction] = useState(null)
  return (
    <AccountContext.Provider
      value={{ setWalletInfo, customBackAction, setCustomBackAction }}
    >
      {children}
    </AccountContext.Provider>
  )
}

const renderPage = () =>
  render(
    <Provider>
      <MemoryRouter initialEntries={['/', '/restore-account']}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <Where />
                <BackButton />
                <RestoreAccountPage />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )

const restore = () => {
  fireEvent.change(screen.getAllByTestId('seed-word-input')[0], {
    target: { value: PHRASE },
  })
  fireEvent.click(screen.getByTestId('step-continue'))
  fireEvent.change(screen.getByTestId('wallet-name-input'), {
    target: { value: 'Old wallet' },
  })
  fireEvent.click(screen.getByTestId('step-continue'))
  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: PASSWORD } })
  fireEvent.click(screen.getByTestId('step-continue'))
}

const flushEffects = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 0)))

beforeEach(() => {
  jest.clearAllMocks()
  setWalletInfo = jest.fn()
  Account.saveAccount.mockResolvedValue(5)
  Account.unlockAccount.mockResolvedValue({ addresses: { ml: 'x' } })
})

test('opens on the phrase and restores the wallet', async () => {
  renderPage()
  expect(screen.getByTestId('enter-phrase-step')).toBeInTheDocument()

  restore()
  expect(
    screen.getByText('Just a sec, we are restoring your wallet...'),
  ).toBeInTheDocument()

  expect(await screen.findByText('Your wallet is restored')).toBeInTheDocument()
  expect(Account.saveAccount).toHaveBeenCalledWith({
    name: 'Old wallet',
    password: PASSWORD,
    mnemonic: PHRASE,
    walletType: 'nativeSegwit',
    walletsToCreate: ['btc', 'ml'],
  })
  expect(Account.unlockAccount).toHaveBeenCalledWith(5, PASSWORD)
  expect(setWalletInfo).toHaveBeenCalledWith({ ml: 'x' }, 5, 'Old wallet')
  expect(
    screen.getByText(
      'Old wallet is back on this device. Its balances appear as soon as they are fetched.',
    ),
  ).toBeInTheDocument()

  await flushEffects()
  act(() => {
    screen.getByTestId('back-button').click()
  })
  expect(location.pathname).toBe('/dashboard')
})

test('opens the wallet from the restored screen', async () => {
  renderPage()
  restore()
  await screen.findByText('Your wallet is restored')

  fireEvent.click(screen.getByTestId('wallet-ready-open'))

  expect(location.pathname).toBe('/dashboard')
})

test('still opens a saved wallet when the unlock afterwards fails', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'log').mockImplementation(() => {})
  Account.unlockAccount.mockRejectedValue(new Error('api down'))
  renderPage()

  restore()

  expect(await screen.findByText('Your wallet is restored')).toBeInTheDocument()
  expect(setWalletInfo).toHaveBeenCalledWith({}, 5, 'Old wallet')
  consoleError.mockRestore()
  console.log.mockRestore()
})

test('keeps everything typed and says why when the wallet cannot be saved', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'log').mockImplementation(() => {})
  Account.saveAccount.mockRejectedValueOnce(new Error('disk full'))
  renderPage()

  restore()
  expect(
    screen.getByText('Just a sec, we are restoring your wallet...'),
  ).toBeInTheDocument()
  expect(screen.getByTestId('password-step')).toBeInTheDocument()

  await waitFor(() =>
    expect(screen.getByTestId('password-error')).toHaveTextContent(
      'Your wallet could not be saved on this device. Please try again.',
    ),
  )
  expect(
    screen.queryByText('Just a sec, we are restoring your wallet...'),
  ).not.toBeInTheDocument()
  expect(setWalletInfo).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Step 3 of 3')).toBeInTheDocument()
  screen
    .getAllByTestId('input')
    .forEach((input) => expect(input).toHaveValue(PASSWORD))

  fireEvent.click(screen.getByTestId('step-continue'))
  expect(screen.getByTestId('password-error')).toBeEmptyDOMElement()
  expect(await screen.findByText('Your wallet is restored')).toBeInTheDocument()
  expect(Account.saveAccount).toHaveBeenCalledTimes(2)
  expect(Account.saveAccount).toHaveBeenLastCalledWith(
    expect.objectContaining({ name: 'Old wallet', mnemonic: PHRASE }),
  )
  consoleError.mockRestore()
  console.log.mockRestore()
})

test('switches between the phrase and the backup file', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('restore-use-backup'))
  expect(screen.getByTestId('backup-file-step')).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('restore-use-phrase'))
  expect(screen.getByTestId('enter-phrase-step')).toBeInTheDocument()
})
