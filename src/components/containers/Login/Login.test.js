import { fireEvent, render, screen } from '@testing-library/react'
import ListAccounts from './Login.tsx'
import { AccountContext } from '@Contexts'

const data = {
  accounts: [{ id: '1', name: 'Account Name' }],
  onSelect: jest.fn(),
  onCreate: jest.fn(),
  delay: 1000,
}

const mockContext = {
  logout: jest.fn(),
  verifyAccountsExistence: jest.fn(),
  deletingAccount: { id: '1', addresses: ['address1'] },
  setRemoveAccountPopupOpen: jest.fn(),
  setDeletingAccount: jest.fn(),
}

test('Renders List Accounts page', () => {
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts {...data} />
    </AccountContext.Provider>,
  )

  expect(screen.getByTestId('list-accounts')).toBeInTheDocument()
  expect(screen.getByTestId('carousel-item')).toBeInTheDocument()
  expect(screen.getByTestId('add-wallet-button')).toBeInTheDocument()
})

test('Render Carousel onSelect', () => {
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts {...data} />
    </AccountContext.Provider>,
  )

  fireEvent.click(screen.getByText('Account Name'))
  expect(data.onSelect).toHaveBeenCalled()
})

test('Render button onCreate', () => {
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts {...data} />
    </AccountContext.Provider>,
  )

  fireEvent.click(screen.getByTestId('add-wallet-button'))
  expect(data.onCreate).toHaveBeenCalled()
})

test('opens the delete dialog for a card without selecting it', () => {
  const onSelect = jest.fn()
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts
        {...data}
        onSelect={onSelect}
      />
    </AccountContext.Provider>,
  )

  fireEvent.click(screen.getByTestId('delete-wallet-button'))

  expect(mockContext.setDeletingAccount).toHaveBeenCalledWith(data.accounts[0])
  expect(mockContext.setRemoveAccountPopupOpen).toHaveBeenCalledWith(true)
  expect(onSelect).not.toHaveBeenCalled()
})

test('gives every wallet the swatch the dashboard uses', () => {
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts
        accounts={[
          { id: '1', name: 'One' },
          { id: '2', name: 'Two' },
        ]}
      />
    </AccountContext.Provider>,
  )

  const avatars = screen
    .getAllByTestId('carousel-item')
    .map((item) => item.querySelector('[style]')?.getAttribute('style'))
  expect(avatars[0]).not.toBe(avatars[1])
  expect(screen.getByText('Choose an account')).toBeInTheDocument()
})

test('works without select and create handlers', () => {
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts accounts={data.accounts} />
    </AccountContext.Provider>,
  )

  fireEvent.click(screen.getByText('Account Name'))
  fireEvent.click(screen.getByTestId('add-wallet-button'))
  expect(screen.getByTestId('list-accounts')).toBeInTheDocument()
})

test('names a wallet that lost its name so it can still be picked or deleted', () => {
  render(
    <AccountContext.Provider value={mockContext}>
      <ListAccounts accounts={[{ id: '9', name: '' }]} />
    </AccountContext.Provider>,
  )

  expect(screen.getByText('Unnamed wallet')).toBeInTheDocument()
})
