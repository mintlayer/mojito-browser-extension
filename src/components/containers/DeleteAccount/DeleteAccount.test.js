import { useContext, useEffect } from 'react'
import { render, fireEvent, screen, waitFor } from '@testing-library/react'
import { AccountContext, AccountProvider, MintlayerContext } from '@Contexts'
import { BrowserRouter } from 'react-router'
import DeleteAccount from './DeleteAccount'

// Keep the output readable: swallow React's act() noise from the async
// delete flow (and the deliberate console.error from the failure paths).
const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})

afterAll(() => {
  errorSpy.mockRestore()
})

const mockNotifyWalletLocked = jest.fn()
const mockStampWalletLock = jest.fn()
const mockGetItem = jest.fn()
const mockSetItem = jest.fn()
const mockRemoveItem = jest.fn()
const mockCheckPassword = jest.fn()
const mockDeleteAccount = jest.fn()
const mockLoadAccounts = jest.fn()
const mockGetAll = jest.fn()

jest.mock('@Browser', () => ({
  ...jest.requireActual('@Browser'),
  notifyWalletLocked: (...args) => mockNotifyWalletLocked(...args),
  stampWalletLock: (...args) => mockStampWalletLock(...args),
}))

jest.mock('@Storage', () => ({
  LocalStorageService: {
    getItem: (...args) => mockGetItem(...args),
    setItem: (...args) => mockSetItem(...args),
    removeItem: (...args) => mockRemoveItem(...args),
  },
}))

jest.mock('@Entities', () => ({
  __esModule: true,
  ...jest.requireActual('@Entities'),
  Account: {
    ...jest.requireActual('@Entities').Account,
    checkPasswordValidity: (...args) => mockCheckPassword(...args),
    deleteAccount: (...args) => mockDeleteAccount(...args),
  },
}))

// verifyAccountsExistence reads the accounts store through AppInfo →
// IndexedDB; intercepting loadAccounts lets a test make the post-delete
// verification fail the way a broken/unavailable IndexedDB does.
jest.mock('@Databases', () => {
  const actual = jest.requireActual('@Databases')
  return {
    __esModule: true,
    ...actual,
    IndexedDB: {
      ...actual.IndexedDB,
      loadAccounts: (...args) => mockLoadAccounts(...args),
      getAll: (...args) => mockGetAll(...args),
    },
  }
})

const mockContext = {
  logout: jest.fn(),
  verifyAccountsExistence: jest.fn(),
  deletingAccount: { id: '1', name: 'Savings' },
  setRemoveAccountPopupOpen: jest.fn(),
}

const mockMintlayerContext = {
  setAllDataFetching: jest.fn(),
}

const memoryRouterFeature = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
  v7_partialHydration: true,
}

const renderSheet = (context = mockContext) =>
  render(
    <BrowserRouter future={memoryRouterFeature}>
      <AccountContext.Provider value={context}>
        <MintlayerContext.Provider value={mockMintlayerContext}>
          <DeleteAccount />
        </MintlayerContext.Provider>
      </AccountContext.Provider>
    </BrowserRouter>,
  )

const toggles = () => screen.getAllByRole('switch')
const continueButton = () => screen.getByTestId('delete-wallet-continue')

const toPassword = () => {
  toggles().forEach((toggle) => fireEvent.click(toggle))
  fireEvent.click(continueButton())
}

describe('DeleteAccount', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockCheckPassword.mockResolvedValue(true)
    mockDeleteAccount.mockResolvedValue(undefined)
    mockLoadAccounts.mockResolvedValue({})
    mockGetAll.mockResolvedValue([])
  })

  it('asks in a sheet which wallet goes and what it costs', () => {
    renderSheet()

    expect(screen.getByTestId('delete-wallet-sheet')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Delete this wallet?' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Savings')).toBeInTheDocument()
    expect(screen.getByText(/cannot be opened\s+again/)).toBeInTheDocument()
    expect(
      screen.getByText('Sites connected to this wallet lose access to it.'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('icon-trash')).toHaveAttribute(
      'stroke',
      'var(--mo-accent)',
    )
  })

  it('names a wallet without a name', () => {
    renderSheet({ ...mockContext, deletingAccount: { id: '2', name: '' } })
    expect(screen.getByText('Unnamed wallet')).toBeInTheDocument()
  })

  it('waits for both acknowledgements', () => {
    renderSheet()

    expect(
      toggles().map((toggle) => toggle.getAttribute('aria-label')),
    ).toEqual([
      'I have saved the recovery phrase of this wallet',
      'I understand this cannot be undone',
    ])
    expect(continueButton()).toBeDisabled()

    fireEvent.click(toggles()[0])
    expect(continueButton()).toBeDisabled()

    fireEvent.click(toggles()[1])
    expect(continueButton()).toBeEnabled()

    fireEvent.click(toggles()[0])
    expect(continueButton()).toBeDisabled()
  })

  it('cancels from the button and from the backdrop', () => {
    renderSheet()

    fireEvent.click(screen.getByTestId('delete-wallet-cancel'))
    fireEvent.click(document.querySelector('.backdrop'))

    expect(mockContext.setRemoveAccountPopupOpen).toHaveBeenCalledTimes(2)
    expect(mockContext.setRemoveAccountPopupOpen).toHaveBeenCalledWith(false)
  })

  it('asks for the password and goes back to the warning', () => {
    renderSheet()
    toPassword()

    expect(
      screen.getByRole('heading', { name: 'Confirm with your password' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Enter the password of Savings to delete it from this device.',
      ),
    ).toBeInTheDocument()
    const submit = screen.getByTestId('delete-wallet-submit')
    expect(submit).toHaveAttribute('type', 'submit')
    expect(submit).toBeDisabled()

    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'secret' },
    })
    expect(submit).toBeEnabled()

    fireEvent.click(screen.getByTestId('delete-wallet-back'))
    expect(
      screen.getByRole('heading', { name: 'Delete this wallet?' }),
    ).toBeInTheDocument()
    expect(continueButton()).toBeEnabled()

    fireEvent.click(continueButton())
    expect(screen.getByPlaceholderText('Password')).toHaveValue('')
  })

  it('does not submit an empty password', () => {
    renderSheet()
    toPassword()

    fireEvent.submit(screen.getByTestId('delete-wallet-submit').closest('form'))

    expect(mockCheckPassword).not.toHaveBeenCalled()
  })

  it('marks a wrong password and clears the mark when typing again', async () => {
    mockCheckPassword.mockResolvedValueOnce(false)
    renderSheet()
    toPassword()
    const input = screen.getByPlaceholderText('Password')
    fireEvent.change(input, { target: { value: 'wrong' } })

    fireEvent.click(screen.getByTestId('delete-wallet-submit'))

    expect(await screen.findByText('Incorrect password')).toBeInTheDocument()
    expect(input).toHaveClass('invalid')
    expect(mockDeleteAccount).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: 'wrong2' } })
    expect(screen.getByTestId('delete-wallet-error')).toBeEmptyDOMElement()
    expect(input).not.toHaveClass('invalid')
  })

  it('frees the sheet when the password cannot be checked', async () => {
    mockCheckPassword.mockRejectedValueOnce(new Error('worker failed'))
    renderSheet()
    toPassword()
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'secret' },
    })

    fireEvent.click(screen.getByTestId('delete-wallet-submit'))

    expect(await screen.findByTestId('delete-wallet-error')).toHaveTextContent(
      'Something went wrong while deleting your wallet. Please try again.',
    )
    expect(errorSpy).toHaveBeenCalledWith(new Error('worker failed'))
    expect(mockDeleteAccount).not.toHaveBeenCalled()
    expect(mockContext.logout).not.toHaveBeenCalled()
    expect(screen.getByTestId('delete-wallet-submit')).toBeEnabled()
    expect(screen.getByTestId('delete-wallet-submit')).toHaveTextContent(
      'Delete wallet',
    )

    fireEvent.click(document.querySelector('.backdrop'))
    expect(mockContext.setRemoveAccountPopupOpen).toHaveBeenCalledWith(false)
  })

  it('locks the sheet while deleting and closes it when done', async () => {
    let finish
    mockDeleteAccount.mockReturnValueOnce(new Promise((r) => (finish = r)))
    renderSheet()
    toPassword()
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'secret' },
    })

    fireEvent.click(screen.getByTestId('delete-wallet-submit'))

    expect(await screen.findByText('Deleting…')).toBeInTheDocument()
    expect(screen.getByTestId('delete-wallet-submit')).toBeDisabled()
    expect(screen.getByTestId('delete-wallet-back')).toBeDisabled()
    fireEvent.click(document.querySelector('.backdrop'))
    fireEvent.submit(screen.getByTestId('delete-wallet-submit').closest('form'))
    expect(mockContext.setRemoveAccountPopupOpen).not.toHaveBeenCalled()
    expect(mockCheckPassword).toHaveBeenCalledTimes(1)

    finish()
    await waitFor(() =>
      expect(mockContext.setRemoveAccountPopupOpen).toHaveBeenCalledWith(false),
    )
    expect(mockDeleteAccount).toHaveBeenCalledWith('1')
    expect(mockContext.logout).toHaveBeenCalledTimes(1)
    expect(mockContext.verifyAccountsExistence).toHaveBeenCalledTimes(1)
    expect(mockMintlayerContext.setAllDataFetching).toHaveBeenCalledWith(false)
    expect(window.location.pathname).toBe('/')
  })
})

/**
 * Regression test for grant revocation on wallet deletion. Deleting the
 * wallet must revoke its dApp connection grants —
 * via logout (AccountProvider.logout), which clears the unlockedAccount
 * registry, stamps the lock mirror to chrome.storage.local ('walletLockAt',
 * the durable witness the worker sweeps when a message is lost) and only
 * then sends the walletLocked notify the background answers by revoking
 * every grant. These tests render the REAL AccountProvider so the whole
 * chain is exercised; the background's own leg (walletLocked → grants gone)
 * is pinned in src/background/main.test.js. A FAILED delete (IndexedDB
 * rejects) must keep the session and grants — revocation is tied to the
 * COMPLETED delete only.
 */
describe('DeleteAccount delete → grant revocation (logout notify)', () => {
  // Seeds the deletingAccount state the real provider starts without.
  const SeedDeletingAccount = () => {
    const { setDeletingAccount } = useContext(AccountContext)
    useEffect(() => {
      setDeletingAccount({ id: 'acc-1', name: 'Main' })
    }, [setDeletingAccount])
    return null
  }

  const renderDeleteFlow = () =>
    render(
      <BrowserRouter future={memoryRouterFeature}>
        <AccountProvider>
          <MintlayerContext.Provider value={mockMintlayerContext}>
            <SeedDeletingAccount />
            <DeleteAccount />
          </MintlayerContext.Provider>
        </AccountProvider>
      </BrowserRouter>,
    )

  // Step 1 (confirmations) → step 2 (password) → submit.
  const submitDeleteFlow = () => {
    screen.getAllByRole('switch').forEach((toggle) => fireEvent.click(toggle))
    fireEvent.click(screen.getByTestId('delete-wallet-continue'))
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'password1234' },
    })
    fireEvent.click(screen.getByTestId('delete-wallet-submit'))
  }

  beforeEach(() => {
    // this describe has its own mock wiring: clear the calls the first
    // describe's tests accumulated, then set the happy-path defaults
    jest.clearAllMocks()
    mockCheckPassword.mockResolvedValue(true)
    mockLoadAccounts.mockResolvedValue({})
    mockGetAll.mockResolvedValue([])
  })

  it('completing the delete flow fires the lock notify: mirror stamped before it, registry cleared', async () => {
    renderDeleteFlow()
    submitDeleteFlow()

    await waitFor(() => expect(mockNotifyWalletLocked).toHaveBeenCalledTimes(1))

    expect(mockDeleteAccount).toHaveBeenCalledWith('acc-1')
    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
    // the mirror lands BEFORE the notify: a lost message still gets the
    // grants swept on the worker's next boot
    expect(mockStampWalletLock).toHaveBeenCalledWith(expect.any(Number))
    expect(mockStampWalletLock.mock.invocationCallOrder[0]).toBeLessThan(
      mockNotifyWalletLocked.mock.invocationCallOrder[0],
    )
  })

  it('a post-delete failure (accounts verification throws) must not skip the revocation', async () => {
    // The wallet data is already gone when the follow-up accounts read
    // fails: logout must have fired BEFORE that failure could swallow it.
    mockLoadAccounts.mockRejectedValueOnce(new Error('IndexedDB unavailable'))

    renderDeleteFlow()
    submitDeleteFlow()

    await waitFor(() => expect(mockNotifyWalletLocked).toHaveBeenCalledTimes(1))
    expect(mockDeleteAccount).toHaveBeenCalledWith('acc-1')
    expect(mockStampWalletLock).toHaveBeenCalledWith(expect.any(Number))
    // same mirror-before-notify parity as the happy path: a lost message
    // still gets the grants swept at the worker's next boot
    expect(mockStampWalletLock.mock.invocationCallOrder[0]).toBeLessThan(
      mockNotifyWalletLocked.mock.invocationCallOrder[0],
    )
  })

  it('a failed delete (IndexedDB rejects) must not revoke and must surface the failure', async () => {
    mockDeleteAccount.mockRejectedValueOnce(new Error('delete failed'))

    renderDeleteFlow()
    submitDeleteFlow()

    // the failure is surfaced instead of leaving the user on the permanent
    // loading screen, and NO revocation fired: the wallet still exists, the
    // session stays unlocked, the grants keep answering
    await screen.findByText(/something went wrong while deleting your wallet/i)
    expect(mockNotifyWalletLocked).not.toHaveBeenCalled()
    expect(mockStampWalletLock).not.toHaveBeenCalled()
    expect(mockRemoveItem).not.toHaveBeenCalled()

    // the form is usable again and a successful retry completes the
    // revocation
    expect(screen.getByTestId('delete-wallet-submit')).toBeEnabled()
    mockDeleteAccount.mockResolvedValueOnce(undefined)
    fireEvent.click(screen.getByTestId('delete-wallet-submit'))
    await waitFor(() => expect(mockNotifyWalletLocked).toHaveBeenCalledTimes(1))
  })

  it('a wrong password starts no delete and revokes nothing', async () => {
    mockCheckPassword.mockResolvedValueOnce(false)

    renderDeleteFlow()
    submitDeleteFlow()

    await screen.findByText('Incorrect password')
    expect(mockCheckPassword).toHaveBeenCalledWith('acc-1', 'password1234')
    expect(mockDeleteAccount).not.toHaveBeenCalled()
    expect(mockNotifyWalletLocked).not.toHaveBeenCalled()
    expect(mockStampWalletLock).not.toHaveBeenCalled()
  })
})
