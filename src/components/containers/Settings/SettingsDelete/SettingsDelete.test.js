import { render, screen, fireEvent } from '@testing-library/react'

import { AccountContext } from '@Contexts'

import SettingsDelete from './SettingsDelete'

test('opens the delete dialog for the open wallet', () => {
  const value = {
    accountID: 3,
    accountName: 'Savings',
    setRemoveAccountPopupOpen: jest.fn(),
    setDeletingAccount: jest.fn(),
  }
  render(
    <AccountContext.Provider value={value}>
      <SettingsDelete />
    </AccountContext.Provider>,
  )

  const row = screen.getByTestId('settings-delete')
  expect(row).toHaveTextContent('Delete wallet')
  expect(row).toHaveTextContent('Save your seed phrase first')
  expect(screen.getByTestId('icon-trash').parentElement).toHaveClass('danger')

  fireEvent.click(row)

  expect(value.setRemoveAccountPopupOpen).toHaveBeenCalledWith(true)
  expect(value.setDeletingAccount).toHaveBeenCalledWith({
    id: 3,
    name: 'Savings',
  })
})
