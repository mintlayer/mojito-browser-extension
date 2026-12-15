import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { AccountContext } from '@Contexts'
import { Account, AccountHelpers } from '@Entities'
import AddWallet from './AddWallet'
import { BrowserRouter } from 'react-router'

jest.mock('@Entities', () => ({
  Account: {
    unlockAccount: jest.fn(),
    getAccount: jest.fn(),
    updateAccount: jest.fn(),
  },
  AccountHelpers: { getEncryptedPrivateKeys: jest.fn() },
}))

const PHRASE = `${'abandon '.repeat(11)}about`

describe('AddWallet', () => {
  const mockContext = {
    accountID: 'test-account-id',
    setWalletInfo: jest.fn(),
  }

  const mockPropsEmpty = {
    account: { seed: {} },
    walletType: {},
    setAllowClosing: jest.fn(),
    setOpenConnectConfirmation: jest.fn(),
  }

  const mockProps = {
    account: {
      seed: {
        encryptedMlTestnetPrivateKey: 'test-encrypted-ml-testnet-private-key',
      },
      walletType: {},
      setAllowClosing: jest.fn(),
      setOpenConnectConfirmation: jest.fn(),
    },
  }

  const memoryRouterFeature = {
    v7_startTransition: true,
    v7_relativeSplatPath: true,
    v7_partialHydration: true,
  }

  const renderAddWallet = (props = mockPropsEmpty) =>
    render(
      <AccountContext.Provider value={mockContext}>
        <BrowserRouter future={memoryRouterFeature}>
          <AddWallet {...props} />
        </BrowserRouter>
      </AccountContext.Provider>,
    )

  const wordFields = () => screen.getAllByTestId('seed-word-input')

  const openPhraseStep = (props) => {
    renderAddWallet(props)
    fireEvent.click(screen.getByText('Next'))
  }

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.clearAllMocks()
    console.error.mockRestore()
  })

  test('renders without crashing', () => {
    renderAddWallet()

    expect(screen.getByText('Next')).toBeInTheDocument()
  })

  test('renders description paragraphs when step is 1', () => {
    renderAddWallet()

    const descriptionParagraphs = screen.getAllByTestId('description-paragraph')

    expect(descriptionParagraphs.length).toBe(2)
    descriptionParagraphs.forEach((paragraph) => {
      expect(paragraph).not.toBeEmptyDOMElement()
    })
  })

  test('asks for the twelve words of the phrase on the second step', () => {
    openPhraseStep()

    expect(
      screen.queryByText(
        'In order to add the wallet, we will ask you to enter your Seed Phrase and password again.',
      ),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('seed-input-grid')).toBeInTheDocument()
    expect(wordFields()).toHaveLength(12)

    fireEvent.change(wordFields()[2], { target: { value: ' Zoo ' } })

    expect(wordFields()[2]).toHaveValue('Zoo')
    expect(wordFields()[1]).toHaveValue('')
  })

  test('spreads a pasted phrase over the fields from the one it lands in', () => {
    openPhraseStep()

    fireEvent.change(wordFields()[10], {
      target: { value: 'Legal  WINNER thank' },
    })

    expect(wordFields().map((field) => field.value)).toEqual([
      ...Array(10).fill(''),
      'legal',
      'winner',
    ])
  })

  test('marks the words it does not know until they are typed again', () => {
    openPhraseStep()
    fireEvent.change(wordFields()[0], { target: { value: PHRASE } })
    fireEvent.change(wordFields()[3], { target: { value: 'notaword' } })

    fireEvent.click(screen.getByText('Next'))

    expect(wordFields()[3]).toHaveAttribute('aria-invalid', 'true')
    expect(wordFields()[2]).not.toHaveAttribute('aria-invalid')
    expect(screen.getByText('Check the highlighted words.')).toBeInTheDocument()
    expect(screen.getByTestId('seed-input-grid')).toBeInTheDocument()

    fireEvent.change(wordFields()[3], { target: { value: 'abandon' } })

    expect(wordFields()[3]).not.toHaveAttribute('aria-invalid')
    expect(
      screen.queryByText('Check the highlighted words.'),
    ).not.toBeInTheDocument()
  })

  test('turns down a phrase whose checksum does not match', () => {
    openPhraseStep()
    fireEvent.change(wordFields()[0], {
      target: { value: 'abandon '.repeat(12) },
    })

    fireEvent.click(screen.getByText('Next'))

    expect(
      screen.getByText('That is not a valid recovery phrase.'),
    ).toBeInTheDocument()
    wordFields().forEach((field) =>
      expect(field).not.toHaveAttribute('aria-invalid'),
    )
  })

  test('adds the Mintlayer wallet with the keys of the phrase typed in', async () => {
    const keys = {
      encryptedMlTestnetPrivateKey: 'tk',
      encryptedMlMainnetPrivateKey: 'mk',
      mlTestnetPrivKeyIv: 'tiv',
      mlMainnetPrivKeyIv: 'miv',
      mlTestnetPrivKeyTag: 'ttag',
      mlMainnetPrivKeyTag: 'mtag',
    }
    Account.unlockAccount.mockResolvedValue({ addresses: 'a', name: 'Main' })
    Account.getAccount.mockResolvedValue({ walletsToCreate: ['btc'] })
    Account.updateAccount.mockResolvedValue(true)
    AccountHelpers.getEncryptedPrivateKeys.mockResolvedValue(keys)
    openPhraseStep({
      ...mockPropsEmpty,
      account: { seed: {}, salt: 'salt', iv: {}, tag: {} },
      walletType: { value: 'ml' },
    })
    fireEvent.change(wordFields()[0], {
      target: { value: PHRASE.toUpperCase() },
    })

    fireEvent.click(screen.getByText('Next'))
    fireEvent.change(screen.getByTestId('input'), {
      target: { value: 'secret' },
    })
    fireEvent.click(screen.getByText('Add Wallet'))

    await waitFor(() =>
      expect(mockPropsEmpty.setOpenConnectConfirmation).toHaveBeenCalledWith(
        false,
      ),
    )
    expect(AccountHelpers.getEncryptedPrivateKeys).toHaveBeenCalledWith(
      'secret',
      'salt',
      PHRASE,
    )
    expect(Account.updateAccount).toHaveBeenCalledWith(
      'test-account-id',
      expect.objectContaining({ walletsToCreate: ['btc', 'ml'] }),
    )
    expect(mockContext.setWalletInfo).toHaveBeenCalledWith(
      'a',
      'test-account-id',
      'Main',
    )
  })

  test('renders password field and submit button when step is 3', async () => {
    renderAddWallet(mockProps)

    const label = screen.getByTestId('label')
    const passwordField = screen.getByTestId('input')

    expect(label).toBeInTheDocument()
    expect(label).toHaveTextContent('Enter your password')

    expect(passwordField).toBeInTheDocument()

    const submitButton = screen.getByTestId('button')
    expect(submitButton).toBeInTheDocument()
    expect(submitButton).toHaveTextContent('Add Wallet')
  })
})
