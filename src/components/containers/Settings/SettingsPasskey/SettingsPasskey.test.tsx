import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'

import SettingsPasskey from './SettingsPasskey'
import { AccountContext } from '@Contexts'
import { Account } from '@Entities'
import * as Passkey from '../../../../services/Crypto/Passkey/Passkey'

jest.mock('@Entities', () => ({
  Account: {
    enrollPasskey: jest.fn(),
    removePasskey: jest.fn(),
    hasPasskey: jest.fn(),
  },
  // AddWallet (pulled in through the @ComposedComponents barrel) also imports this
  AccountHelpers: {},
}))

// The component imports the passkey service via this relative path (webpack
// cannot resolve subpaths of the '@Cryptos' alias). Mocking this exact
// specifier (no virtual registration — the module exists, and virtual mocks
// are applied unreliably across suites in --runInBand runs) makes both the
// component's import and the handle imported above resolve to the mock.
jest.mock('../../../../services/Crypto/Passkey/Passkey', () => ({
  isSupported: jest.fn(),
}))

const mockedPasskey = Passkey.isSupported as jest.Mock
const mockedEnrollPasskey = Account.enrollPasskey as jest.Mock
const mockedRemovePasskey = Account.removePasskey as jest.Mock
const mockedHasPasskey = Account.hasPasskey as jest.Mock

const renderComponent = () =>
  render(
    <AccountContext.Provider value={{ accountID: 'acc-1' }}>
      <SettingsPasskey />
    </AccountContext.Provider>,
  )

const openPasskeySheet = async () => {
  renderComponent()
  fireEvent.click(
    await screen.findByRole('switch', { name: 'Unlock with passkey' }),
  )
}

const typePassword = async (password: string) => {
  const input = await screen.findByTestId('input')
  fireEvent.change(input, { target: { value: password } })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockedPasskey.mockResolvedValue(true)
  mockedHasPasskey.mockResolvedValue(false)
})

describe('SettingsPasskey', () => {
  describe('when passkeys are not supported', () => {
    it('renders nothing', async () => {
      mockedPasskey.mockResolvedValue(false)

      renderComponent()
      await act(async () => {})

      expect(mockedPasskey).toHaveBeenCalledTimes(1)
      expect(screen.queryByTestId('settings-passkey')).not.toBeInTheDocument()
      expect(mockedHasPasskey).not.toHaveBeenCalled()
    })

    it('renders nothing when the support check fails', async () => {
      mockedPasskey.mockRejectedValue(new Error('NotAllowedError'))

      renderComponent()
      await act(async () => {})

      expect(screen.queryByTestId('settings-passkey')).not.toBeInTheDocument()
      expect(mockedHasPasskey).not.toHaveBeenCalled()
    })
  })

  describe('when supported and not enrolled', () => {
    it('opens the sheet from the switch alone, which is the only control', async () => {
      renderComponent()
      const toggle = await screen.findByRole('switch', {
        name: 'Unlock with passkey',
      })
      const row = screen.getByTestId('settings-passkey').firstElementChild

      expect(row?.tagName).toBe('DIV')
      expect(row?.querySelectorAll('button')).toHaveLength(1)

      fireEvent.click(screen.getByText('Unlock with passkey'))
      expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
      expect(screen.queryByTestId('passkey-status')).not.toBeInTheDocument()

      fireEvent.click(toggle)
      expect(await screen.findByTestId('passkey-status')).toBeInTheDocument()
    })

    it('shows the not-set-up status and a disabled enable button', async () => {
      await openPasskeySheet()

      const status = await screen.findByTestId('passkey-status')
      expect(status).toHaveTextContent(
        'Passkey unlock is not set up for this account.',
      )
      expect(mockedHasPasskey).toHaveBeenCalledWith('acc-1')

      const enableButton = screen.getByRole('button', {
        name: 'Enable passkey unlock',
      })
      expect(enableButton).toBeDisabled()
    })

    it('enables the button once a password is typed', async () => {
      await openPasskeySheet()

      const enableButton = await screen.findByRole('button', {
        name: 'Enable passkey unlock',
      })
      expect(enableButton).toBeDisabled()

      await typePassword('wallet-password')

      expect(enableButton).toBeEnabled()
    })

    it('asks for the wallet password in its field', async () => {
      await openPasskeySheet()

      expect(await screen.findByTestId('input')).toHaveAttribute(
        'placeholder',
        'Enter your password',
      )
    })

    it('enrolls the passkey, closes the sheet and turns the switch on', async () => {
      mockedEnrollPasskey.mockResolvedValue(undefined)

      await openPasskeySheet()

      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Passkey unlock enabled.',
      )
      expect(screen.queryByTestId('passkey-status')).not.toBeInTheDocument()
      await waitFor(() =>
        expect(
          screen.getByRole('switch', { name: 'Unlock with passkey' }),
        ).toBeChecked(),
      )
      expect(mockedEnrollPasskey).toHaveBeenCalledTimes(1)
      expect(mockedEnrollPasskey).toHaveBeenCalledWith(
        'acc-1',
        'wallet-password',
      )
    })

    it('shows the other wallet as it is stored after a switch', async () => {
      mockedEnrollPasskey.mockResolvedValue(undefined)
      const { rerender } = render(
        <AccountContext.Provider value={{ accountID: 'acc-1' }}>
          <SettingsPasskey />
        </AccountContext.Provider>,
      )
      fireEvent.click(
        await screen.findByRole('switch', { name: 'Unlock with passkey' }),
      )
      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )
      await screen.findByTestId('toast')
      expect(
        screen.getByRole('switch', { name: 'Unlock with passkey' }),
      ).toBeChecked()

      rerender(
        <AccountContext.Provider value={{ accountID: 'acc-2' }}>
          <SettingsPasskey />
        </AccountContext.Provider>,
      )
      await act(async () => {})

      expect(mockedHasPasskey).toHaveBeenLastCalledWith('acc-2')
      expect(
        screen.getByRole('switch', { name: 'Unlock with passkey' }),
      ).not.toBeChecked()
    })

    it('starts with an empty password when the sheet opens again', async () => {
      mockedEnrollPasskey.mockResolvedValue(undefined)
      await openPasskeySheet()
      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )
      await screen.findByTestId('toast')

      fireEvent.click(
        screen.getByRole('switch', { name: 'Unlock with passkey' }),
      )

      expect(await screen.findByTestId('input')).toHaveValue('')
    })

    it('shows an error message when enrollment fails', async () => {
      mockedEnrollPasskey.mockRejectedValue(new Error('Something failed'))

      await openPasskeySheet()

      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )

      const error = await screen.findByTestId('passkey-error')
      expect(error).toHaveTextContent('Something failed')
      expect(screen.getByTestId('passkey-status')).toBeInTheDocument()
      expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
    })

    it('shows the incorrect-password message for an unlock-shaped rejection', async () => {
      // unlockAccount rejects a PLAIN OBJECT ({ name: '', error }) with no
      // .message property — it must map to the incorrect-password text.
      mockedEnrollPasskey.mockRejectedValue({
        name: '',
        addresses: {},
        error: 'cipher failure detail',
      })

      await openPasskeySheet()

      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )

      const error = await screen.findByTestId('passkey-error')
      expect(error).toHaveTextContent('Incorrect password. Please try again.')
      expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
    })

    it('maps a PASSKEY_UNSUPPORTED message to friendly text', async () => {
      mockedEnrollPasskey.mockRejectedValue(new Error('PASSKEY_UNSUPPORTED'))

      await openPasskeySheet()

      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )

      const error = await screen.findByTestId('passkey-error')
      expect(error).toHaveTextContent(
        'This device or browser does not support passkey unlock.',
      )
    })

    it('maps a NotAllowedError DOMException to friendly text', async () => {
      mockedEnrollPasskey.mockRejectedValue({
        name: 'NotAllowedError',
        message: 'NotAllowedError: The user aborted the request.',
      })

      await openPasskeySheet()

      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )

      const error = await screen.findByTestId('passkey-error')
      expect(error).toHaveTextContent(
        'The passkey prompt was cancelled or not allowed. Please try again.',
      )
    })

    it('shows the generic message when the rejection is null', async () => {
      mockedEnrollPasskey.mockRejectedValue(null)

      await openPasskeySheet()

      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )

      const error = await screen.findByTestId('passkey-error')
      expect(error).toHaveTextContent('Something went wrong. Please try again.')
    })
  })

  describe('when supported and already enrolled', () => {
    it('shows the enabled status and the remove button', async () => {
      mockedHasPasskey.mockResolvedValue(true)

      await openPasskeySheet()

      await waitFor(() =>
        expect(screen.getByTestId('passkey-status')).toHaveTextContent(
          'Passkey unlock is enabled.',
        ),
      )
      expect(mockedHasPasskey).toHaveBeenCalledWith('acc-1')
      expect(
        screen.getByRole('button', { name: 'Remove passkey' }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Enable passkey unlock' }),
      ).not.toBeInTheDocument()
    })

    it('keeps the remove button disabled until a password is typed', async () => {
      mockedHasPasskey.mockResolvedValue(true)

      await openPasskeySheet()

      const removeButton = await screen.findByRole('button', {
        name: 'Remove passkey',
      })
      expect(removeButton).toBeDisabled()

      await typePassword('wallet-password')

      expect(removeButton).toBeEnabled()
    })

    it('removes the passkey with the account id and typed password', async () => {
      mockedHasPasskey.mockResolvedValue(true)
      mockedRemovePasskey.mockResolvedValue(undefined)

      await openPasskeySheet()

      const removeButton = await screen.findByRole('button', {
        name: 'Remove passkey',
      })
      expect(removeButton).toBeDisabled()

      await typePassword('wallet-password')
      await waitFor(() => expect(removeButton).toBeEnabled())
      fireEvent.click(removeButton)

      expect(await screen.findByTestId('toast')).toHaveTextContent(
        'Passkey unlock removed.',
      )
      expect(screen.queryByTestId('passkey-status')).not.toBeInTheDocument()
      await waitFor(() =>
        expect(
          screen.getByRole('switch', { name: 'Unlock with passkey' }),
        ).not.toBeChecked(),
      )
      expect(mockedRemovePasskey).toHaveBeenCalledTimes(1)
      expect(mockedRemovePasskey).toHaveBeenCalledWith(
        'acc-1',
        'wallet-password',
      )
    })

    it('shows an error message when removal fails', async () => {
      mockedHasPasskey.mockResolvedValue(true)
      mockedRemovePasskey.mockRejectedValue(new Error('Something failed'))

      await openPasskeySheet()

      const removeButton = await screen.findByRole('button', {
        name: 'Remove passkey',
      })
      expect(removeButton).toBeDisabled()

      await typePassword('wallet-password')
      await waitFor(() => expect(removeButton).toBeEnabled())
      fireEvent.click(removeButton)

      const error = await screen.findByTestId('passkey-error')
      expect(error).toHaveTextContent('Something failed')
    })
  })

  describe('error wording and sheet handling', () => {
    const failEnrolment = async (rejection: unknown) => {
      mockedEnrollPasskey.mockRejectedValue(rejection)
      await openPasskeySheet()
      await typePassword('wallet-password')
      fireEvent.click(
        screen.getByRole('button', { name: 'Enable passkey unlock' }),
      )
      return screen.findByTestId('passkey-error')
    }

    it('maps an InvalidStateError to the already-registered text', async () => {
      const error = await failEnrolment({
        name: 'InvalidStateError',
        message: 'credential exists',
      })
      expect(error).toHaveTextContent(
        'This device already has a passkey registered for the wallet.',
      )
    })

    it.each([
      ['PRF_NOT_SUPPORTED', 'does not support the passkey unlock (PRF)'],
      ['PASSKEY_BLOB_INVALID', 'Stored passkey data is invalid.'],
    ])('maps %s to friendly text', async (code, text) => {
      const error = await failEnrolment(new Error(code))
      expect(error).toHaveTextContent(text)
    })

    it('falls back to the generic text for an object with no message', async () => {
      const error = await failEnrolment({ name: 'Weird', error: 42 })
      expect(error).toHaveTextContent('Something went wrong. Please try again.')
    })

    it('closes the sheet from its backdrop', async () => {
      await openPasskeySheet()
      expect(await screen.findByTestId('input')).toBeInTheDocument()

      fireEvent.click(document.querySelector('.backdrop') as Element)

      expect(screen.queryByTestId('input')).not.toBeInTheDocument()
    })

    it('does not look for a passkey without an open wallet', async () => {
      render(
        <AccountContext.Provider value={{ accountID: null }}>
          <SettingsPasskey />
        </AccountContext.Provider>,
      )
      await screen.findByRole('switch', { name: 'Unlock with passkey' })

      expect(mockedHasPasskey).not.toHaveBeenCalled()
    })
  })
})
