import * as React from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react'

import RestoreAccountMnemonic from './RestoreAccountMnemonic'
import { AccountProvider, SettingsProvider } from '@Contexts'
import { AccountContext } from '@Contexts'
import { BTC, BTC_ADDRESS_TYPE_ENUM } from '@Cryptos'

const SAMPLE_MNEMONIC =
  'pave defy issue grant pear balance mad scatter summer weasel spend metal'
const PASSWORD = 'Mojito-Wallet1'

const memoryRouterFeature = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
  v7_partialHydration: true,
}

const renderWithProviders = (ui, initialEntries = ['/restore-account']) =>
  render(
    <AccountProvider>
      <SettingsProvider>
        <MemoryRouter
          initialEntries={initialEntries}
          future={memoryRouterFeature}
        >
          {ui}
        </MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )

const Flow = ({ initialStep = 1, ...props }) => {
  const [step, setStep] = React.useState(initialStep)
  return (
    <>
      <span data-testid="current-step">{step}</span>
      <RestoreAccountMnemonic
        step={step}
        setStep={setStep}
        validateMnemonicFn={BTC.validateMnemonic}
        defaultBTCWordList={BTC.getWordList()}
        onStepsFinished={jest.fn()}
        {...props}
      />
    </>
  )
}

const currentStep = () => screen.getByTestId('current-step').textContent
const fields = () => screen.getAllByTestId('seed-word-input')
const continueButton = () => screen.getByTestId('step-continue')

const typePhrase = (words) =>
  words.forEach((word, index) => {
    fireEvent.change(fields()[index], { target: { value: word } })
  })

afterEach(() => {
  delete navigator.clipboard
})

test('asks for twelve words and waits for all of them', () => {
  renderWithProviders(<Flow />)

  expect(screen.getByTestId('restore-account')).toBeInTheDocument()
  expect(fields()).toHaveLength(12)
  expect(continueButton()).toBeDisabled()
  expect(screen.queryByTestId('seed-paste')).not.toBeInTheDocument()

  typePhrase(SAMPLE_MNEMONIC.split(' ').slice(0, 11))
  expect(continueButton()).toBeDisabled()

  fireEvent.click(screen.getByRole('button', { name: '24 words' }))
  expect(fields()).toHaveLength(24)
  expect(fields()[0]).toHaveValue('')
})

test('spreads a phrase pasted into one field over the grid', () => {
  renderWithProviders(<Flow />)

  fireEvent.change(fields()[0], { target: { value: SAMPLE_MNEMONIC } })

  SAMPLE_MNEMONIC.split(' ').forEach((word, index) => {
    expect(fields()[index]).toHaveValue(word)
  })
  expect(continueButton()).toBeEnabled()
})

test('grows the grid when a 24 word phrase is pasted', () => {
  renderWithProviders(<Flow />)
  const long = `${SAMPLE_MNEMONIC} ${SAMPLE_MNEMONIC}`

  fireEvent.change(fields()[0], { target: { value: long } })

  expect(fields()).toHaveLength(24)
  expect(fields()[23]).toHaveValue('metal')
})

test('moves to the next field on Enter and leaves the grid after the last', () => {
  renderWithProviders(<Flow />)

  fields()[0].focus()
  fireEvent.keyDown(fields()[0], { key: 'Enter' })
  expect(fields()[1]).toHaveFocus()

  fireEvent.keyDown(fields()[1], { key: 'a' })
  expect(fields()[1]).toHaveFocus()

  fields()[11].focus()
  fireEvent.keyDown(fields()[11], { key: 'Enter' })
  expect(fields()[11]).not.toHaveFocus()
})

test('points at unknown words and rejects a bad checksum', () => {
  renderWithProviders(<Flow />)
  const words = SAMPLE_MNEMONIC.split(' ')

  typePhrase([...words.slice(0, 4), 'xyzzy', ...words.slice(5)])
  fireEvent.click(continueButton())

  expect(screen.getByTestId('enter-phrase-error')).toHaveTextContent(
    'Check the highlighted words.',
  )
  expect(fields()[4]).toHaveAttribute('aria-invalid', 'true')
  expect(currentStep()).toBe('1')

  fireEvent.change(fields()[4], { target: { value: words[4] } })
  expect(screen.getByTestId('enter-phrase-error')).toBeEmptyDOMElement()
  expect(fields()[4]).not.toHaveAttribute('aria-invalid')

  fireEvent.change(fields()[0], { target: { value: words[1] } })
  fireEvent.change(fields()[1], { target: { value: words[0] } })
  fireEvent.click(continueButton())
  expect(screen.getByTestId('enter-phrase-error')).toHaveTextContent(
    'That is not a valid recovery phrase.',
  )
})

test('pastes from the clipboard and clears it afterwards', async () => {
  const writeText = jest.fn(() => Promise.resolve())
  navigator.clipboard = {
    readText: jest.fn(() =>
      Promise.resolve(` ${SAMPLE_MNEMONIC.toUpperCase()}`),
    ),
    writeText,
  }
  renderWithProviders(<Flow />)

  fireEvent.click(screen.getByTestId('seed-paste'))

  await waitFor(() => expect(fields()[11]).toHaveValue('metal'))
  expect(writeText).toHaveBeenCalledWith('')
})

test('ignores a clipboard it cannot read or that holds nothing', async () => {
  const readText = jest
    .fn()
    .mockRejectedValueOnce(new Error('denied'))
    .mockResolvedValueOnce('   ')
  navigator.clipboard = { readText, writeText: jest.fn() }
  renderWithProviders(<Flow />)

  fireEvent.click(screen.getByTestId('seed-paste'))
  await waitFor(() => expect(readText).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByTestId('seed-paste'))
  await waitFor(() => expect(readText).toHaveBeenCalledTimes(2))

  expect(fields()[0]).toHaveValue('')
  expect(navigator.clipboard.writeText).not.toHaveBeenCalled()
})

test('offers the backup file instead', () => {
  const useBackup = jest.fn()
  renderWithProviders(<Flow onUseBackup={useBackup} />)

  fireEvent.click(screen.getByTestId('restore-use-backup'))

  expect(useBackup).toHaveBeenCalledTimes(1)
})

test('restores with the phrase, a name and a password', () => {
  const finished = jest.fn()
  renderWithProviders(<Flow onStepsFinished={finished} />)

  typePhrase(SAMPLE_MNEMONIC.split(' ').map((word) => ` ${word} `))
  fireEvent.click(continueButton())
  expect(currentStep()).toBe('2')
  expect(screen.getByLabelText('Step 2 of 3')).toBeInTheDocument()

  fireEvent.change(screen.getByTestId('wallet-name-input'), {
    target: { value: 'Restored' },
  })
  fireEvent.click(continueButton())
  expect(currentStep()).toBe('3')

  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: PASSWORD } })
  fireEvent.click(continueButton())

  expect(finished).toHaveBeenCalledWith(
    'Restored',
    PASSWORD,
    SAMPLE_MNEMONIC,
    BTC_ADDRESS_TYPE_ENUM.NATIVE_SEGWIT,
    ['btc', 'ml'],
  )
})

test('starts over when the password step is reached without a phrase', () => {
  const finished = jest.fn()
  renderWithProviders(
    <Flow
      initialStep={3}
      onStepsFinished={finished}
    />,
  )

  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: PASSWORD } })
  fireEvent.click(continueButton())

  expect(finished).not.toHaveBeenCalled()
  expect(currentStep()).toBe('1')
})

test('goes back a step with the phrase kept, then out of the flow', () => {
  let location

  const BackButton = () => {
    const { customBackAction } = React.useContext(AccountContext)
    return (
      <button
        data-testid="back-button"
        onClick={() => customBackAction && customBackAction()}
      />
    )
  }

  const RestoreAccountMock = () => {
    location = useLocation()
    return (
      <>
        <BackButton />
        <Flow />
      </>
    )
  }

  const PrevPageMock = () => {
    location = useLocation()
    return <></>
  }

  renderWithProviders(
    <Routes>
      <Route
        path="/restore-account"
        element={<RestoreAccountMock />}
      />
      <Route
        path="/"
        element={<PrevPageMock />}
      />
    </Routes>,
    ['/', '/restore-account'],
  )

  typePhrase(SAMPLE_MNEMONIC.split(' '))
  fireEvent.click(continueButton())
  expect(screen.getByLabelText('Step 2 of 3')).toBeInTheDocument()

  act(() => {
    screen.getByTestId('back-button').click()
  })
  expect(location.pathname).toBe('/restore-account')
  expect(fields()[11]).toHaveValue('metal')

  act(() => {
    screen.getByTestId('back-button').click()
  })
  expect(location.pathname).toBe('/')
})

test('does not mind a clipboard it cannot clear', async () => {
  navigator.clipboard = {
    readText: jest.fn(() => Promise.resolve(SAMPLE_MNEMONIC)),
    writeText: jest.fn(() => Promise.reject(new Error('denied'))),
  }
  renderWithProviders(<Flow />)

  fireEvent.click(screen.getByTestId('seed-paste'))

  await waitFor(() => expect(fields()[11]).toHaveValue('metal'))
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('')
})

test('clears the clipboard after a phrase is pasted into a field', () => {
  navigator.clipboard = {
    readText: jest.fn(),
    writeText: jest.fn(() => Promise.resolve()),
  }
  renderWithProviders(<Flow />)

  fireEvent.change(fields()[0], { target: { value: 'pave defy' } })

  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('')
  expect(fields()[1]).toHaveValue('defy')
})

test('does not clear the clipboard for a single typed word', () => {
  navigator.clipboard = {
    readText: jest.fn(),
    writeText: jest.fn(() => Promise.resolve()),
  }
  renderWithProviders(<Flow />)

  fireEvent.change(fields()[0], { target: { value: 'pave ' } })

  expect(navigator.clipboard.writeText).not.toHaveBeenCalled()
  expect(fields()[0]).toHaveValue('pave')
})

test('pastes into a grid of the same length from the first field', async () => {
  navigator.clipboard = {
    readText: jest.fn(() => Promise.resolve('pave defy')),
    writeText: jest.fn(() => Promise.resolve()),
  }
  renderWithProviders(<Flow />)
  fireEvent.change(fields()[5], { target: { value: 'keep' } })

  fireEvent.click(screen.getByTestId('seed-paste'))

  await waitFor(() => expect(fields()[1]).toHaveValue('defy'))
  expect(fields()).toHaveLength(12)
  expect(fields()[5]).toHaveValue('keep')
})
