import { render, screen, fireEvent, waitFor } from '@testing-library/react'

import { AccountContext } from '@Contexts'
import { Account } from '@Entities'

import SettingsBackup from './SettingsBackup'

jest.mock('@Entities', () => ({
  Account: { backupAccountToJSON: jest.fn() },
}))

const renderBackup = (value = { accountID: 7, accountName: 'Main' }) =>
  render(
    <AccountContext.Provider value={value}>
      <SettingsBackup />
    </AccountContext.Provider>,
  )

const row = () => screen.getByTestId('settings-backup-component')

beforeEach(() => {
  Account.backupAccountToJSON.mockReset()
  Account.backupAccountToJSON.mockResolvedValue(undefined)
})

test('exports the open wallet as a file', async () => {
  renderBackup()

  expect(row()).toHaveTextContent('Back up wallet')
  expect(row()).toHaveTextContent('Encrypted JSON file')
  fireEvent.click(row())

  await waitFor(() =>
    expect(Account.backupAccountToJSON).toHaveBeenCalledWith({
      id: 7,
      name: 'Main',
    }),
  )
  expect(screen.getByText('Encrypted JSON file')).not.toHaveClass(
    'subtitleDanger',
  )
})

test('says so when there is no wallet to export', async () => {
  renderBackup({ accountID: null, accountName: '' })

  fireEvent.click(row())

  expect(
    await screen.findByText('No wallet is available to back up.'),
  ).toHaveClass('subtitleDanger')
  expect(Account.backupAccountToJSON).not.toHaveBeenCalled()
})

test('passes the upgrade hint through and hides other failures', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  Account.backupAccountToJSON.mockRejectedValueOnce(
    Object.assign(new Error('Unlock once to upgrade.'), {
      code: 'ENCRYPTION_OUTDATED',
    }),
  )
  renderBackup()

  fireEvent.click(row())
  expect(await screen.findByText('Unlock once to upgrade.')).toBeInTheDocument()

  Account.backupAccountToJSON.mockRejectedValueOnce(new Error('disk full'))
  fireEvent.click(row())
  expect(
    await screen.findByText('Backup failed. Please try again.'),
  ).toBeInTheDocument()

  Account.backupAccountToJSON.mockRejectedValueOnce(undefined)
  fireEvent.click(row())
  await waitFor(() =>
    expect(Account.backupAccountToJSON).toHaveBeenCalledTimes(3),
  )
  expect(
    await screen.findByText('Backup failed. Please try again.'),
  ).toBeInTheDocument()

  Account.backupAccountToJSON.mockResolvedValueOnce(undefined)
  fireEvent.click(row())
  expect(await screen.findByText('Encrypted JSON file')).toBeInTheDocument()
  expect(consoleError).toHaveBeenCalledTimes(3)
  consoleError.mockRestore()
})
