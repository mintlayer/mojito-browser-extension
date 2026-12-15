import React from 'react'
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import RestoreAccountJson from './RestoreAccountJson'
import { AccountContext, AccountProvider, SettingsProvider } from '@Contexts'
import { Account } from '@Entities'
import { AppInfo } from '@Constants'

import { backupFixture } from '../../../../tests/mock/backupFixture'

jest.mock('@Entities', () => ({
  Account: {
    restoreAccountFromJSON: jest.fn(),
  },
  NetworkTypeEntity: {
    get: jest.fn(),
    set: jest.fn(),
  },
}))

const INVALID_SHAPE =
  'The JSON file does not contain all required keys or has invalid values.'

const memoryRouterFeature = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
  v7_partialHydration: true,
}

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

const Where = () => {
  location = useLocation()
  return null
}

const renderRestore = (props = {}) =>
  render(
    <MemoryRouter
      initialEntries={['/', '/restore-account']}
      future={memoryRouterFeature}
    >
      <AccountProvider>
        <SettingsProvider>
          <Routes>
            <Route
              path="/restore-account"
              element={
                <>
                  <Where />
                  <BackButton />
                  <RestoreAccountJson {...props} />
                </>
              }
            />
            <Route
              path="/"
              element={<Where />}
            />
          </Routes>
        </SettingsProvider>
      </AccountProvider>
    </MemoryRouter>,
  )

const fileOf = (content, name = 'backup.json') =>
  new File([content], name, { type: 'application/json' })

const upload = (file) =>
  fireEvent.change(screen.getByTestId('file-input'), {
    target: { files: [file] },
  })

const uploadValid = async () => {
  upload(fileOf(JSON.stringify(backupFixture())))
  await screen.findByText('backup.json')
}

const back = async () => {
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  act(() => {
    screen.getByTestId('back-button').click()
  })
}

beforeEach(() => {
  Account.restoreAccountFromJSON.mockReset()
  Account.restoreAccountFromJSON.mockResolvedValue(undefined)
})

test('starts on the file step with Continue disabled', () => {
  renderRestore()

  expect(screen.getByTestId('backup-file-step')).toBeInTheDocument()
  expect(screen.getByLabelText('Step 1 of 2')).toBeInTheDocument()
  expect(screen.getByText('Drag & drop or click to upload')).toBeInTheDocument()
  expect(screen.getByTestId('backup-continue')).toBeDisabled()
  expect(screen.queryByTestId('restore-use-phrase')).not.toBeInTheDocument()
})

test('accepts the file the wallet exports and shows its details', async () => {
  renderRestore()

  await uploadValid()
  expect(screen.getByText(/Ready to import/)).toBeInTheDocument()
  expect(screen.getByTestId('backup-error')).toBeEmptyDOMElement()
  expect(screen.getByTestId('icon-check')).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('backup-continue'))

  expect(screen.getByLabelText('Step 2 of 2')).toBeInTheDocument()
  expect(screen.getByText('Test Wallet')).toBeInTheDocument()
  expect(screen.getByText('#1')).toBeInTheDocument()
  expect(screen.getByText('BTC, ML')).toBeInTheDocument()
  expect(
    screen.getByText(
      "You'll need your password to unlock this wallet after restoring.",
    ),
  ).toBeInTheDocument()
})

test.each([
  ['broken JSON', '{ invalid', 'Invalid JSON file.'],
  ['a file missing keys', '{"id": 1}', INVALID_SHAPE],
])('rejects %s and keeps Continue disabled', async (_, content, message) => {
  renderRestore()

  upload(fileOf(content))

  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(screen.getByTestId('backup-continue')).toBeDisabled()
  expect(screen.getByTestId('icon-share')).toBeInTheDocument()
})

test('drops an accepted file when the next one is rejected', async () => {
  renderRestore()

  await uploadValid()
  upload(fileOf('{ invalid', 'other.json'))

  expect(await screen.findByText('Invalid JSON file.')).toBeInTheDocument()
  expect(screen.getByTestId('backup-continue')).toBeDisabled()
})

test('rejects a file over the size limit before reading it', () => {
  const readAsText = jest.spyOn(FileReader.prototype, 'readAsText')
  renderRestore()
  const file = fileOf('{}')
  Object.defineProperty(file, 'size', {
    value: AppInfo.MAX_UPLOAD_FILE_SIZE + 1,
  })

  upload(file)

  expect(
    screen.getByText('The file size exceeds the maximum limit of 64 KB.'),
  ).toBeInTheDocument()
  expect(readAsText).not.toHaveBeenCalled()
  readAsText.mockRestore()
})

test('accepts a file exactly at the size limit', async () => {
  renderRestore()
  const file = fileOf(JSON.stringify(backupFixture()))
  Object.defineProperty(file, 'size', { value: AppInfo.MAX_UPLOAD_FILE_SIZE })

  upload(file)

  expect(await screen.findByText('backup.json')).toBeInTheDocument()
})

test.each([
  ['onerror', 'Error reading the file. Please try again.'],
  ['onabort', 'File reading was aborted. Please try again.'],
])('reports a reader %s', (handler, message) => {
  const readAsText = jest
    .spyOn(FileReader.prototype, 'readAsText')
    .mockImplementation(function fail() {
      this[handler]()
    })
  renderRestore()

  upload(fileOf('{}'))

  expect(screen.getByText(message)).toBeInTheDocument()
  readAsText.mockRestore()
})

test('ignores an empty pick and an empty drop', () => {
  const readAsText = jest.spyOn(FileReader.prototype, 'readAsText')
  renderRestore()

  fireEvent.change(screen.getByTestId('file-input'), { target: { files: [] } })
  fireEvent.drop(screen.getByTestId('backup-dropzone'), {
    dataTransfer: { files: [] },
  })

  expect(readAsText).not.toHaveBeenCalled()
  readAsText.mockRestore()
})

test('takes a dropped file and lights up while one is dragged over', async () => {
  renderRestore()
  const dropzone = screen.getByTestId('backup-dropzone')

  fireEvent.dragOver(dropzone)
  expect(dropzone).toHaveClass('active')
  fireEvent.dragLeave(dropzone)
  expect(dropzone).not.toHaveClass('active')

  fireEvent.dragOver(dropzone)
  fireEvent.drop(dropzone, {
    dataTransfer: { files: [fileOf(JSON.stringify(backupFixture()))] },
  })

  expect(dropzone).not.toHaveClass('active')
  expect(await screen.findByText('backup.json')).toBeInTheDocument()
  expect(dropzone).toHaveClass('uploaded')
})

test('opens the picker on click, Enter and Space only', () => {
  renderRestore()
  const click = jest.spyOn(screen.getByTestId('file-input'), 'click')
  const dropzone = screen.getByTestId('backup-dropzone')

  fireEvent.click(dropzone)
  fireEvent.keyDown(dropzone, { key: 'Enter' })
  fireEvent.keyDown(dropzone, { key: ' ' })
  fireEvent.keyDown(dropzone, { key: 'a' })

  expect(click).toHaveBeenCalledTimes(3)
})

test('clears the picker so the same file can be picked again', async () => {
  renderRestore()
  const input = screen.getByTestId('file-input')
  const setValue = jest.fn()
  Object.defineProperty(input, 'value', {
    configurable: true,
    get: () => '',
    set: setValue,
  })

  upload(fileOf(JSON.stringify(backupFixture())))

  expect(setValue).toHaveBeenCalledWith('')
  expect(await screen.findByText('backup.json')).toBeInTheDocument()
})

test('marks the drop zone when the file is rejected', async () => {
  renderRestore()

  upload(fileOf('{ invalid'))

  await screen.findByText('Invalid JSON file.')
  expect(screen.getByTestId('backup-dropzone')).toHaveClass('failed')
})

test('restores the wallet and sends the user to unlock it', async () => {
  renderRestore()

  await uploadValid()
  fireEvent.click(screen.getByTestId('backup-continue'))
  fireEvent.click(screen.getByTestId('backup-restore'))

  expect(screen.getByTestId('backup-restore')).toBeDisabled()
  expect(Account.restoreAccountFromJSON).toHaveBeenCalledWith(backupFixture())
  expect(await screen.findByText('Your wallet is restored')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Test Wallet is back on this device. Unlock it with the password it had when you backed it up.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByText(/This wallet came from a file, not from this device/),
  ).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: /Unlock wallet/ }))
  expect(location.pathname).toBe('/')
})

test('stays on the details with an error when the restore fails', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  Account.restoreAccountFromJSON.mockRejectedValueOnce(new Error('failed'))
  renderRestore()

  await uploadValid()
  fireEvent.click(screen.getByTestId('backup-continue'))
  fireEvent.click(screen.getByTestId('backup-restore'))

  expect(
    await screen.findByText('Error restoring account from JSON file.'),
  ).toBeInTheDocument()
  expect(screen.getByTestId('backup-restore')).toBeEnabled()
  expect(screen.queryByText('Your wallet is restored')).not.toBeInTheDocument()

  Account.restoreAccountFromJSON.mockResolvedValueOnce(undefined)
  fireEvent.click(screen.getByTestId('backup-restore'))
  await waitFor(() =>
    expect(screen.getByTestId('backup-restore-error')).toBeEmptyDOMElement(),
  )
  expect(await screen.findByText('Your wallet is restored')).toBeInTheDocument()
  consoleError.mockRestore()
})

test('goes back from the details to the file, then to the phrase', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  Account.restoreAccountFromJSON.mockRejectedValueOnce(new Error('failed'))
  const usePhrase = jest.fn()
  renderRestore({ onUsePhrase: usePhrase })

  await uploadValid()
  fireEvent.click(screen.getByTestId('backup-continue'))
  fireEvent.click(screen.getByTestId('backup-restore'))
  await screen.findByText('Error restoring account from JSON file.')

  await back()
  expect(screen.getByTestId('backup-file-step')).toBeInTheDocument()
  expect(screen.getByTestId('backup-error')).toBeEmptyDOMElement()
  expect(screen.getByText('backup.json')).toBeInTheDocument()

  await back()
  expect(usePhrase).toHaveBeenCalledTimes(1)
  expect(location.pathname).toBe('/restore-account')

  fireEvent.click(screen.getByTestId('restore-use-phrase'))
  expect(usePhrase).toHaveBeenCalledTimes(2)
  consoleError.mockRestore()
})

test('leaves for the login without a phrase screen to go back to', async () => {
  renderRestore()

  await back()

  expect(location.pathname).toBe('/')
})

test('leaves for the login from the restored screen', async () => {
  renderRestore({ onUsePhrase: jest.fn() })

  await uploadValid()
  fireEvent.click(screen.getByTestId('backup-continue'))
  fireEvent.click(screen.getByTestId('backup-restore'))
  await screen.findByText('Your wallet is restored')

  await back()

  expect(location.pathname).toBe('/')
})
