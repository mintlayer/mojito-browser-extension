import { useContext, useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { render, screen, fireEvent, act } from '@testing-library/react'

import SetAccount from './CreateAccount'
import { AccountProvider, SettingsProvider } from '@Contexts'
import { AccountContext } from '@Contexts'
import { BTC } from '@Cryptos'

const PHRASE =
  'pave defy issue grant pear balance mad scatter summer weasel spend metal'.split(
    ' ',
  )
const PASSWORD = 'Mojito-Wallet1'
const memoryRouterFeature = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
  v7_partialHydration: true,
}

const renderWithProviders = (ui, initialEntries = ['/set-account']) =>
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

const Flow = ({ initialStep = 1, words = PHRASE, ...props }) => {
  const [step, setStep] = useState(initialStep)
  return (
    <>
      <span data-testid="current-step">{step}</span>
      <SetAccount
        step={step}
        setStep={setStep}
        words={words}
        defaultBTCWordList={BTC.getWordList()}
        {...props}
      />
    </>
  )
}

const currentStep = () => screen.getByTestId('current-step').textContent

const missingPositions = () =>
  screen
    .getAllByLabelText(/^Word \d+, missing$/)
    .map((cell) => Number(cell.getAttribute('aria-label').match(/\d+/)[0]))

test('generates the phrase when the flow starts without one', () => {
  const generate = jest.fn()
  renderWithProviders(
    <SetAccount
      step={1}
      setStep={jest.fn()}
      onGenerateMnemonic={generate}
    />,
  )

  expect(generate).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('seed-phrase-reveal')).toBeDisabled()
})

test('does not generate a phrase it already has', () => {
  const generate = jest.fn()
  renderWithProviders(
    <SetAccount
      step={1}
      setStep={jest.fn()}
      words={PHRASE}
      onGenerateMnemonic={generate}
    />,
  )

  expect(generate).not.toHaveBeenCalled()
})

test('keeps the phrase out of the page until it is revealed', () => {
  renderWithProviders(<Flow />)

  expect(screen.getByTestId('set-account')).toBeInTheDocument()
  expect(screen.queryByText(PHRASE[0])).not.toBeInTheDocument()
  expect(screen.getByTestId('recovery-phrase-saved')).toBeDisabled()
  expect(
    screen.getByText('Mojito can never recover this phrase for you.'),
  ).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('seed-phrase-reveal'))

  PHRASE.forEach((word) => expect(screen.getByText(word)).toBeInTheDocument())
  expect(screen.getByTestId('recovery-phrase-saved')).toBeEnabled()

  fireEvent.click(screen.getByTestId('recovery-phrase-saved'))
  expect(currentStep()).toBe('2')
})

test('fills the gaps from the bank, takes a word back and rejects wrong words', () => {
  renderWithProviders(<Flow initialStep={2} />)

  const gaps = missingPositions()
  expect(gaps).toHaveLength(3)
  expect(screen.getAllByTestId('word-bank-chip')).toHaveLength(6)
  expect(screen.getByTestId('step-continue')).toBeDisabled()

  const decoy = screen
    .getAllByTestId('word-bank-chip')
    .find((chip) => !PHRASE.includes(chip.textContent))
  fireEvent.click(decoy)
  expect(decoy).toBeDisabled()

  gaps.slice(1).forEach((position) => {
    fireEvent.click(screen.getByRole('button', { name: PHRASE[position - 1] }))
  })
  expect(screen.getByTestId('step-continue')).toBeEnabled()

  fireEvent.click(screen.getByTestId('step-continue'))
  expect(screen.getByTestId('confirm-phrase-error')).toHaveTextContent(
    'Those words are not the ones in your phrase.',
  )
  expect(currentStep()).toBe('2')

  fireEvent.click(
    screen.getByRole('button', {
      name: `Word ${gaps[0]}, ${decoy.textContent}`,
    }),
  )
  expect(screen.getByTestId('confirm-phrase-error')).toBeEmptyDOMElement()
  expect(decoy).toBeEnabled()

  fireEvent.click(screen.getByRole('button', { name: PHRASE[gaps[0] - 1] }))
  fireEvent.click(screen.getByTestId('step-continue'))
  expect(currentStep()).toBe('3')
})

test('names the wallet and finishes with the password', () => {
  const finished = jest.fn()
  renderWithProviders(
    <Flow
      initialStep={3}
      onStepsFinished={finished}
    />,
  )

  const name = screen.getByTestId('wallet-name-input')
  expect(name).toHaveValue('Main wallet')

  fireEvent.change(name, { target: { value: 'abc' } })
  fireEvent.blur(name)
  expect(screen.getByTestId('step-continue')).toBeDisabled()
  expect(
    screen.getByText('The wallet name should have at least 4 characters.'),
  ).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Savings' }))
  expect(name).toHaveValue('Savings')
  fireEvent.change(name, { target: { value: '  My savings  ' } })
  fireEvent.click(screen.getByTestId('step-continue'))
  expect(currentStep()).toBe('4')

  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: 'weak' } })
  fireEvent.blur(password)
  expect(screen.getByTestId('password-error')).toHaveTextContent(
    'Use at least 8 characters',
  )

  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: `${PASSWORD}x` } })
  expect(screen.getByTestId('password-error')).toHaveTextContent(
    'Both passwords have to be the same.',
  )
  expect(screen.getByTestId('step-continue')).toBeDisabled()

  fireEvent.change(repeat, { target: { value: PASSWORD } })
  expect(screen.getByTestId('password-error')).toBeEmptyDOMElement()
  fireEvent.click(screen.getByTestId('step-continue'))

  expect(finished).toHaveBeenCalledWith('My savings', PASSWORD, ['btc', 'ml'])
})

test('goes back a step, then out of the flow', () => {
  let location

  const BackButton = () => {
    const { customBackAction } = useContext(AccountContext)
    return (
      <button
        data-testid="back-button"
        onClick={() => customBackAction && customBackAction()}
      />
    )
  }

  const SetAccountMock = () => {
    location = useLocation()
    return (
      <>
        <BackButton />
        <Flow initialStep={2} />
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
        path="/set-account"
        element={<SetAccountMock />}
      />
      <Route
        path="/"
        element={<PrevPageMock />}
      />
    </Routes>,
    ['/', '/set-account'],
  )

  expect(screen.getByLabelText('Step 2 of 4')).toBeInTheDocument()

  act(() => {
    screen.getByTestId('back-button').click()
  })
  expect(location.pathname).toBe('/set-account')
  expect(screen.getByLabelText('Step 1 of 4')).toBeInTheDocument()

  act(() => {
    screen.getByTestId('back-button').click()
  })
  expect(location.pathname).toBe('/')
})

test('ignores a pick once every gap is filled', () => {
  renderWithProviders(<Flow initialStep={2} />)

  const gaps = missingPositions()
  gaps.forEach((position) => {
    fireEvent.click(screen.getByRole('button', { name: PHRASE[position - 1] }))
  })
  const decoy = screen
    .getAllByTestId('word-bank-chip')
    .find((chip) => !PHRASE.includes(chip.textContent))
  fireEvent.click(decoy)

  expect(decoy).toBeEnabled()
  gaps.forEach((position) =>
    expect(
      screen.getByRole('button', {
        name: `Word ${position}, ${PHRASE[position - 1]}`,
      }),
    ).toBeInTheDocument(),
  )
})

test('returns to the name when the password step has none behind it', () => {
  const finished = jest.fn()
  renderWithProviders(
    <Flow
      initialStep={4}
      onStepsFinished={finished}
    />,
  )

  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: PASSWORD } })
  fireEvent.click(screen.getByTestId('step-continue'))

  expect(finished).not.toHaveBeenCalled()
  expect(currentStep()).toBe('3')
})

test('finishes quietly without a finish handler', () => {
  renderWithProviders(<Flow initialStep={3} />)

  fireEvent.click(screen.getByTestId('step-continue'))
  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: PASSWORD } })
  fireEvent.click(screen.getByTestId('step-continue'))

  expect(currentStep()).toBe('4')
})

test('shows the strength of the password as it is typed', () => {
  renderWithProviders(<Flow initialStep={3} />)
  fireEvent.click(screen.getByTestId('step-continue'))

  const meter = () => screen.getByRole('progressbar', { name: /strength/ })
  expect(meter()).toHaveAttribute('aria-valuenow', '0')
  expect(meter()).toHaveAttribute('aria-label', 'Password strength')

  fireEvent.change(screen.getAllByTestId('input')[0], {
    target: { value: PASSWORD },
  })
  expect(meter()).toHaveAttribute('aria-valuenow', '4')
  expect(meter()).toHaveAttribute('aria-label', 'Password strength: Strong')

  fireEvent.change(screen.getAllByTestId('input')[0], {
    target: { value: 'Mojito1!' },
  })
  expect(meter()).toHaveAttribute('aria-valuenow', '2')
  expect(meter()).toHaveAttribute('aria-label', 'Password strength: Fair')
  expect(screen.getByLabelText('Step 4 of 4')).toBeInTheDocument()
})

test('keeps the name when coming back to it', () => {
  renderWithProviders(<Flow initialStep={3} />)

  fireEvent.change(screen.getByTestId('wallet-name-input'), {
    target: { value: 'Holiday fund' },
  })
  fireEvent.click(screen.getByTestId('step-continue'))
  expect(currentStep()).toBe('4')
})

test('shows why the wallet could not be made until the fields say more', () => {
  renderWithProviders(
    <Flow
      initialStep={4}
      error="Could not save"
    />,
  )

  expect(screen.getByTestId('password-error')).toHaveTextContent(
    'Could not save',
  )

  const [password, repeat] = screen.getAllByTestId('input')
  fireEvent.change(password, { target: { value: PASSWORD } })
  fireEvent.change(repeat, { target: { value: 'other' } })
  expect(screen.getByTestId('password-error')).toHaveTextContent(
    'Both passwords have to be the same.',
  )

  fireEvent.change(repeat, { target: { value: PASSWORD } })
  expect(screen.getByTestId('password-error')).toHaveTextContent(
    'Could not save',
  )
})
