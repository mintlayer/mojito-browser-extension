import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext } from '@Contexts'
import { Account, loadAccountSubRoutines } from '@Entities'

import CreateAccountPage from './CreateAccount.tsx'

jest.mock('@Entities', () => ({
  Account: { saveAccount: jest.fn(), unlockAccount: jest.fn() },
  loadAccountSubRoutines: jest.fn(),
}))

const PHRASE =
  'pave defy issue grant pear balance mad scatter summer weasel spend metal'
const OTHER =
  'soon segment kick safe toy chase deliver boat increase fossil nominee bracket'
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

const renderPage = (wrap = (ui) => ui) =>
  render(
    wrap(
      <Provider>
        <MemoryRouter initialEntries={['/', '/set-account']}>
          <Routes>
            <Route
              path="*"
              element={
                <>
                  <Where />
                  <BackButton />
                  <CreateAccountPage />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </Provider>,
    ),
  )

const generator = (...phrases) => {
  const queue = [...phrases]
  loadAccountSubRoutines.mockImplementation(() =>
    Promise.resolve({
      generateNewAccountMnemonic: () => Promise.resolve(queue.shift()),
    }),
  )
}

const shownWords = () =>
  screen
    .getAllByTestId('seed-word-cell')
    .map((cell) => cell.querySelector('span:last-child').textContent)

const walkToPassword = async () => {
  await waitFor(() =>
    expect(screen.getByTestId('seed-phrase-reveal')).toBeEnabled(),
  )
  fireEvent.click(screen.getByTestId('seed-phrase-reveal'))
  const words = shownWords()
  fireEvent.click(screen.getByTestId('recovery-phrase-saved'))
  screen.getAllByLabelText(/^Word \d+, missing$/).forEach(() => {
    const [slot] = screen.getAllByLabelText(/^Word \d+, missing$/)
    const position = Number(slot.getAttribute('aria-label').match(/\d+/)[0])
    fireEvent.click(screen.getByRole('button', { name: words[position - 1] }))
  })
  fireEvent.click(screen.getByTestId('step-continue'))
  fireEvent.change(screen.getByTestId('wallet-name-input'), {
    target: { value: 'Holiday fund' },
  })
  fireEvent.click(screen.getByTestId('step-continue'))
  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: PASSWORD } })
  return words
}

beforeEach(() => {
  jest.clearAllMocks()
  setWalletInfo = jest.fn()
  generator(PHRASE)
  Account.saveAccount.mockResolvedValue(42)
  Account.unlockAccount.mockResolvedValue({
    addresses: { btc: 'a' },
    name: 'Holiday fund',
  })
})

test('creates the wallet, opens it and drops the phrase', async () => {
  renderPage()
  const words = await walkToPassword()
  expect(words.join(' ')).toBe(PHRASE)

  fireEvent.click(screen.getByTestId('step-continue'))
  expect(
    screen.getByText('Just a sec, we are creating your wallet...'),
  ).toBeInTheDocument()

  expect(await screen.findByText('Your wallet is ready')).toBeInTheDocument()
  expect(Account.saveAccount).toHaveBeenCalledWith({
    name: 'Holiday fund',
    password: PASSWORD,
    mnemonic: PHRASE,
    walletType: 'nativeSegwit',
    walletsToCreate: ['btc', 'ml'],
  })
  expect(Account.unlockAccount).toHaveBeenCalledWith(42, PASSWORD)
  expect(setWalletInfo).toHaveBeenCalledWith({ btc: 'a' }, 42, 'Holiday fund')
  expect(
    screen.getByText(
      'Holiday fund has been created on this device. Fund it with Bitcoin or ML to get started.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByText(PHRASE.split(' ')[0])).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('wallet-ready-open'))
  expect(location.pathname).toBe('/dashboard')
})

test('keeps everything typed and says why when the wallet cannot be saved', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  Account.saveAccount.mockRejectedValueOnce(new Error('disk full'))
  renderPage()
  await walkToPassword()

  fireEvent.click(screen.getByTestId('step-continue'))
  expect(
    screen.getByText('Just a sec, we are creating your wallet...'),
  ).toBeInTheDocument()
  expect(screen.getByTestId('password-step')).toBeInTheDocument()

  await waitFor(() =>
    expect(screen.getByTestId('password-error')).toHaveTextContent(
      'Your wallet could not be saved on this device. Please try again.',
    ),
  )
  expect(
    screen.queryByText('Just a sec, we are creating your wallet...'),
  ).not.toBeInTheDocument()
  expect(consoleError).toHaveBeenCalledWith(new Error('disk full'))
  expect(Account.unlockAccount).not.toHaveBeenCalled()
  expect(setWalletInfo).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Step 4 of 4')).toBeInTheDocument()
  screen
    .getAllByTestId('input')
    .forEach((input) => expect(input).toHaveValue(PASSWORD))

  fireEvent.click(screen.getByTestId('step-continue'))
  expect(screen.getByTestId('password-error')).toBeEmptyDOMElement()
  expect(await screen.findByText('Your wallet is ready')).toBeInTheDocument()
  expect(Account.saveAccount).toHaveBeenCalledTimes(2)
  expect(Account.saveAccount).toHaveBeenLastCalledWith(
    expect.objectContaining({ name: 'Holiday fund', mnemonic: PHRASE }),
  )
  consoleError.mockRestore()
})

test('sends a saved wallet to the lock screen when it cannot be opened', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  Account.unlockAccount.mockRejectedValueOnce({ error: 'api down' })
  renderPage()
  await walkToPassword()

  fireEvent.click(screen.getByTestId('step-continue'))

  expect(await screen.findByText('Your wallet is ready')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Holiday fund has been created on this device. Unlock it with your password to get started.',
    ),
  ).toBeInTheDocument()
  expect(screen.getByTestId('wallet-ready-open')).toHaveTextContent(
    'Unlock wallet',
  )
  expect(setWalletInfo).not.toHaveBeenCalled()
  expect(Account.saveAccount).toHaveBeenCalledTimes(1)
  expect(screen.queryByTestId('set-account')).not.toBeInTheDocument()
  expect(screen.queryByText(PHRASE.split(' ')[0])).not.toBeInTheDocument()

  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  act(() => {
    screen.getByTestId('back-button').click()
  })
  expect(location.pathname).toBe('/')

  fireEvent.click(screen.getByTestId('wallet-ready-open'))
  expect(location.pathname).toBe('/')
  consoleError.mockRestore()
})

test('names the ready screen after the typed name if the unlock has none', async () => {
  Account.unlockAccount.mockResolvedValue({ addresses: {}, name: '' })
  renderPage()
  await walkToPassword()
  fireEvent.click(screen.getByTestId('step-continue'))

  expect(
    await screen.findByText(/^Holiday fund has been created/),
  ).toBeInTheDocument()
})

test('the back button opens the wallet once it is made', async () => {
  renderPage()
  await walkToPassword()
  fireEvent.click(screen.getByTestId('step-continue'))
  await screen.findByText('Your wallet is ready')
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

  act(() => {
    screen.getByTestId('back-button').click()
  })

  expect(location.pathname).toBe('/dashboard')
})

test('the back button leaves the flow before the wallet is made', async () => {
  renderPage()
  await waitFor(() =>
    expect(screen.getByTestId('seed-phrase-reveal')).toBeEnabled(),
  )

  act(() => {
    screen.getByTestId('back-button').click()
  })

  expect(location.pathname).toBe('/')
})

test('keeps the first phrase when the generator runs twice', async () => {
  generator(PHRASE, OTHER)
  renderPage((ui) => <React.StrictMode>{ui}</React.StrictMode>)

  await waitFor(() =>
    expect(screen.getByTestId('seed-phrase-reveal')).toBeEnabled(),
  )
  await waitFor(() => expect(loadAccountSubRoutines).toHaveBeenCalledTimes(2))
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  fireEvent.click(screen.getByTestId('seed-phrase-reveal'))

  expect(shownWords().join(' ')).toBe(PHRASE)
})
