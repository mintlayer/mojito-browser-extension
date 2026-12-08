import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SettingsRecoveryVerification from './SettingsRecoveryVerification'
import { AccountContext } from '@Contexts'

const verification = jest.fn()
const renderComponent = () =>
  render(
    <AccountContext.Provider
      value={{
        accountID: 'acc-1',
        recoveryPhraseVerified: false,
        recoveryPhraseVerifiedAccountID: 'acc-1',
        verifyRecoveryPhrase: verification,
      }}
    >
      <SettingsRecoveryVerification />
    </AccountContext.Provider>,
  )

const fillAndSubmit = async () => {
  const user = userEvent.setup()
  const inputs = screen.getAllByTestId('input')
  await user.type(inputs[0], 'wallet-password')
  await user.type(
    inputs[1],
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
  )
  await user.click(
    screen.getByRole('button', { name: 'Verify recovery phrase' }),
  )
}

beforeEach(() => jest.clearAllMocks())

test('submits both secrets, clears them on success, and never renders secret values', async () => {
  verification.mockResolvedValue(undefined)
  renderComponent()
  await fillAndSubmit()
  await screen.findByRole('status')
  await waitFor(() => {
    expect(
      screen
        .getAllByTestId('input')
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['', ''])
  })
  expect(verification).toHaveBeenCalledWith(
    'wallet-password',
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
  )
  expect(document.body.textContent).not.toContain('wallet-password')
})

test.each(['wrong phrase', 'wrong password'])(
  '%s failure is generic and clears both secret inputs',
  async () => {
    verification.mockRejectedValue(new Error('secret-specific failure'))
    renderComponent()
    await fillAndSubmit()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Verification failed. Check your entries and try again.',
    )
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId('input')
          .map((input) => (input as HTMLInputElement).value),
      ).toEqual(['', ''])
    })
    expect(document.body.textContent).not.toContain('secret-specific failure')
  },
)
