import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

import { AccountProvider, SettingsProvider } from '@Contexts'
import SetPassword from './SetPassword.tsx'

const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

afterAll(() => {
  errorSpy.mockRestore()
})

const mockCheckPasswordResponse = {
  addresses: {
    btcMainnetAddress: 'btcMainnetAddress',
    btcTestnetAddress: 'btcTestnetAddress',
    mlMainnetAddress: 'mlMainnetAddress',
    mlTestnetAddress: 'mlTestnetAddress',
  },
}

const mockCheckPassword = jest.fn()

beforeEach(() => {
  jest.clearAllMocks()
  mockCheckPassword.mockResolvedValue(mockCheckPasswordResponse)
})

const _data = {
  account: { id: '1', name: 'Account Name' },
  onChangePassword: jest.fn(),
  onSubmit: jest.fn(),
  checkPassword: mockCheckPassword,
}

const memoryRouterFeatures = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
  v7_partialHydration: true,
}

const setup = ({ data = _data } = {}) => {
  const utils = render(
    <AccountProvider>
      <SettingsProvider>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/',
              state: { account: data.account },
            },
          ]}
          future={memoryRouterFeatures}
        >
          <SetPassword {...data} />
        </MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )
  const title = screen.getByRole('heading', { name: 'Mojito' })
  const account = screen.getByText(data.account.name)
  const password = screen.getByPlaceholderText('Password')
  const loginButton = screen.getByTestId('login-password-submit')
  return {
    title,
    account,
    password,
    loginButton,
    utils,
  }
}

test('Renders SetAccountPassword page', () => {
  const { title, account, password, loginButton } = setup()

  expect(title).toBeInTheDocument()
  expect(account).toBeInTheDocument()
  expect(password).toBeInTheDocument()
  expect(loginButton).toBeInTheDocument()
})

test('Renders SetAccountPassword page with change password', async () => {
  const { password } = setup()

  fireEvent.change(password, { target: { value: 'change' } })

  expect(_data.onChangePassword).toHaveBeenCalled()
})

test('Click login button onSubmit', async () => {
  const checkPassword = async () => {
    return new Promise((resolve) => {
      resolve({
        addresses: {
          btcMainnetAddress: 'btcMainnetAddress',
          btcTestnetAddress: 'btcTestnetAddress',
          mlMainnetAddress: 'mlMainnetAddress',
          mlTestnetAddress: 'mlTestnetAddress',
        },
      })
    })
  }

  render(
    <AccountProvider>
      <SettingsProvider>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/',
              state: { account: _data.account },
            },
          ]}
          future={memoryRouterFeatures}
        >
          <SetPassword
            {..._data}
            checkPassword={checkPassword}
          />
        </MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )

  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'wallet-password' },
  })
  const loginButton = screen.getByTestId('login-password-submit')
  fireEvent.click(loginButton)
  await waitFor(() => {
    expect(_data.onSubmit).toHaveBeenCalled()
  })
})

test('Click login button onSubmit - error', async () => {
  const checkPassword = async () => {
    return new Promise((_, reject) => {
      reject()
    })
  }

  render(
    <AccountProvider>
      <SettingsProvider>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/',
              state: { account: _data.account },
            },
          ]}
          future={memoryRouterFeatures}
        >
          <SetPassword
            {..._data}
            checkPassword={checkPassword}
          />
        </MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )

  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'wrong-password' },
  })
  const loginButton = screen.getByTestId('login-password-submit')

  fireEvent.click(loginButton)

  await waitFor(() => {
    expect(screen.getByTestId('lock-notice')).toHaveTextContent(
      'Incorrect password',
    )
  })
  expect(_data.onSubmit).not.toHaveBeenCalled()
})

test('keeps Unlock off until a password is typed', () => {
  const { loginButton, password } = setup()

  expect(loginButton).toBeDisabled()
  fireEvent.change(password, { target: { value: 'typed' } })
  expect(loginButton).toBeEnabled()
})

test('offers restoring from the seed phrase', () => {
  setup()

  expect(screen.getByTestId('lock-restore')).toHaveTextContent(
    'Forgot password? Restore wallet',
  )
})

const renderWith = (props, { path = '/', state } = {}) => {
  let location
  const Where = () => {
    location = require('react-router').useLocation()
    return null
  }
  const utils = render(
    <AccountProvider>
      <SettingsProvider>
        <MemoryRouter
          initialEntries={[{ pathname: path, state }]}
          future={memoryRouterFeatures}
        >
          <SetPassword
            checkPassword={mockCheckPassword}
            {...props}
          />
          <Where />
        </MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )
  return { ...utils, location: () => location }
}

const ACCOUNT = { id: '1', name: 'Account Name' }

test('takes the account from the route when none is passed', () => {
  renderWith({}, { state: { account: { id: '9', name: 'From route' } } })
  expect(screen.getByText('From route')).toBeInTheDocument()
})

test('sends a forgotten password to the restore flow', () => {
  const { location } = renderWith({ selectedAccount: ACCOUNT })
  fireEvent.click(screen.getByTestId('lock-restore'))
  expect(location().pathname).toBe('/restore-account')
})

test('reports typing and unlocks with the typed password', async () => {
  const onChangePassword = jest.fn()
  const onSubmit = jest.fn()
  renderWith({ selectedAccount: ACCOUNT, onChangePassword, onSubmit })

  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'secret' },
  })
  expect(onChangePassword).toHaveBeenCalledWith('secret')

  fireEvent.click(screen.getByTestId('login-password-submit'))
  expect(screen.getByTestId('lock-notice')).toHaveTextContent('Unlocking…')
  expect(screen.getByTestId('lock-notice')).not.toHaveClass('noticeBad')
  expect(screen.getByTestId('login-password-submit')).toBeDisabled()

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      mockCheckPasswordResponse.addresses,
      '1',
      'Account Name',
    ),
  )
  expect(mockCheckPassword).toHaveBeenCalledWith('1', 'secret')
})

test('does not submit an empty password', () => {
  renderWith({ selectedAccount: ACCOUNT })
  fireEvent.submit(screen.getByTestId('lock-screen'))
  expect(mockCheckPassword).not.toHaveBeenCalled()
  expect(screen.getByTestId('lock-notice')).toBeEmptyDOMElement()
})

test('does not submit twice while unlocking', async () => {
  let resolve
  mockCheckPassword.mockReturnValueOnce(new Promise((r) => (resolve = r)))
  renderWith({ selectedAccount: ACCOUNT })
  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'secret' },
  })

  fireEvent.submit(screen.getByTestId('lock-screen'))
  fireEvent.submit(screen.getByTestId('lock-screen'))

  expect(mockCheckPassword).toHaveBeenCalledTimes(1)
  resolve(mockCheckPasswordResponse)
  await waitFor(() => expect(mockCheckPassword).toHaveBeenCalledTimes(1))
  expect(screen.getByTestId('lock-notice')).toHaveTextContent('Unlocking…')
})

test.each([
  ['a result without addresses', () => Promise.resolve({})],
  ['a rejected check', () => Promise.reject(new Error('bad'))],
  ['no result', () => Promise.resolve(null)],
])('says the password is wrong for %s', async (_, result) => {
  mockCheckPassword.mockImplementationOnce(result)
  const onSubmit = jest.fn()
  renderWith({ selectedAccount: ACCOUNT, onSubmit })
  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'wrong' },
  })

  fireEvent.click(screen.getByTestId('login-password-submit'))

  expect(await screen.findByText('Incorrect password')).toHaveClass('noticeBad')
  expect(screen.getByPlaceholderText('Password')).toHaveClass('invalid')
  expect(onSubmit).not.toHaveBeenCalled()
})

test('unlocks without onSubmit or onChangePassword handlers', async () => {
  renderWith({ selectedAccount: ACCOUNT })
  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'secret' },
  })
  fireEvent.click(screen.getByTestId('login-password-submit'))
  await waitFor(() => expect(mockCheckPassword).toHaveBeenCalled())
})

describe('passkey', () => {
  test('tries the passkey once on arrival and unlocks with it', async () => {
    const unlockWithPasskey = jest.fn(() =>
      Promise.resolve(mockCheckPasswordResponse),
    )
    const onSubmit = jest.fn()
    renderWith({
      selectedAccount: ACCOUNT,
      hasPasskey: true,
      unlockWithPasskey,
      onSubmit,
    })

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        mockCheckPasswordResponse.addresses,
        '1',
        'Account Name',
      ),
    )
    expect(unlockWithPasskey).toHaveBeenCalledTimes(1)
    expect(unlockWithPasskey).toHaveBeenCalledWith('1')
  })

  test.each([
    ['rejects', () => Promise.reject(new Error('cancelled'))],
    ['returns nothing', () => Promise.resolve(null)],
    ['returns no addresses', () => Promise.resolve({})],
  ])('falls back to the password when the passkey %s', async (_, result) => {
    const unlockWithPasskey = jest.fn(result)
    renderWith({
      selectedAccount: ACCOUNT,
      hasPasskey: true,
      unlockWithPasskey,
    })

    expect(
      await screen.findByText('Passkey unlock failed — enter your password'),
    ).toBeInTheDocument()
    expect(unlockWithPasskey).toHaveBeenCalledTimes(1)

    const retry = screen.getByTestId('passkey-unlock-retry')
    expect(retry).toHaveTextContent('Use passkey')
    expect(screen.getByTestId('icon-fingerprint')).toBeInTheDocument()
    fireEvent.click(retry)
    await waitFor(() => expect(unlockWithPasskey).toHaveBeenCalledTimes(2))
  })

  test('unlocks from the retry button too', async () => {
    const unlockWithPasskey = jest
      .fn()
      .mockRejectedValueOnce(new Error('cancelled'))
      .mockResolvedValueOnce(mockCheckPasswordResponse)
    const onSubmit = jest.fn()
    renderWith({
      selectedAccount: ACCOUNT,
      hasPasskey: true,
      unlockWithPasskey,
      onSubmit,
    })
    await screen.findByText('Passkey unlock failed — enter your password')

    fireEvent.click(screen.getByTestId('passkey-unlock-retry'))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  })

  test('offers no passkey without an enrolled one or an unlocker', () => {
    const unlockWithPasskey = jest.fn()
    const { unmount } = renderWith({
      selectedAccount: ACCOUNT,
      unlockWithPasskey,
    })
    expect(screen.queryByTestId('passkey-unlock-retry')).not.toBeInTheDocument()
    expect(unlockWithPasskey).not.toHaveBeenCalled()
    unmount()

    renderWith({ selectedAccount: ACCOUNT, hasPasskey: true })
    expect(screen.queryByTestId('passkey-unlock-retry')).not.toBeInTheDocument()
  })
})
