import { act, fireEvent, render, screen } from '@testing-library/react'

const mockStore: { sites: any; lastError: any; listeners: any[] } = {
  sites: {},
  lastError: null,
  listeners: [],
}
const mockSendMessage = jest.fn((_message, callback) => callback())

jest.mock('@Browser', () => ({
  Browser: {
    storage: {
      local: {
        get: (_keys: string[], callback: (data: any) => void) =>
          callback(
            mockStore.sites === undefined
              ? undefined
              : { connectedSites: mockStore.sites },
          ),
      },
      onChanged: {
        addListener: (listener: any) => mockStore.listeners.push(listener),
        removeListener: (listener: any) => {
          mockStore.listeners = mockStore.listeners.filter(
            (item) => item !== listener,
          )
        },
      },
    },
    runtime: {
      get lastError() {
        return mockStore.lastError
      },
      sendMessage: (message: any, callback: () => void) =>
        mockSendMessage(message, callback),
    },
  },
}))

import SettingsConnections from './SettingsConnections'

const row = () => screen.getByTestId('settings-connections')

beforeEach(() => {
  mockStore.sites = {}
  mockStore.lastError = null
  mockStore.listeners = []
  mockSendMessage.mockClear()
})

test('says when nothing is connected and shows an empty sheet', () => {
  render(<SettingsConnections />)

  expect(row()).toHaveTextContent('No sites connected')
  fireEvent.click(row())
  expect(
    screen.getByText('No websites are connected to your wallet yet.'),
  ).toBeInTheDocument()
})

test('counts one site and many sites', () => {
  mockStore.sites = { 'https://a.example': { timestamp: 1 } }
  const { unmount } = render(<SettingsConnections />)
  expect(row()).toHaveTextContent('1 site connected')
  unmount()

  mockStore.sites = {
    'https://a.example': { timestamp: 1 },
    'https://b.example': { timestamp: 2 },
  }
  render(<SettingsConnections />)
  expect(row()).toHaveTextContent('2 sites connected')
})

test('lists the newest connection first with its date', () => {
  mockStore.sites = {
    'https://old.example': { timestamp: Date.UTC(2026, 0, 1) },
    'https://new.example': { timestamp: Date.UTC(2026, 5, 1) },
    'https://undated.example': {},
  }
  render(<SettingsConnections />)
  fireEvent.click(row())

  const items = screen.getAllByRole('listitem')
  expect(items[0]).toHaveTextContent('new.example')
  expect(items[1]).toHaveTextContent('old.example')
  expect(items[2]).toHaveTextContent('Connected unknown date')
  expect(items[0]).toHaveTextContent(
    `Connected ${new Date(Date.UTC(2026, 5, 1)).toLocaleString()}`,
  )
})

test('disconnects a site and reads the list again', () => {
  mockStore.sites = { 'https://a.example': { timestamp: 1 } }
  render(<SettingsConnections />)
  fireEvent.click(row())

  mockStore.sites = {}
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

  expect(mockSendMessage).toHaveBeenCalledWith(
    { action: 'disconnectSite', origin: 'https://a.example' },
    expect.any(Function),
  )
  expect(row()).toHaveTextContent('No sites connected')
})

test('logs a failed disconnect and still refreshes', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  mockStore.sites = { 'https://a.example': { timestamp: 1 } }
  render(<SettingsConnections />)
  fireEvent.click(row())

  mockSendMessage.mockImplementationOnce((_message, callback) => {
    mockStore.lastError = { message: 'gone' }
    callback()
    mockStore.lastError = null
  })
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

  expect(consoleError).toHaveBeenCalledWith('[Mojito] Disconnect error:', {
    message: 'gone',
  })
  consoleError.mockRestore()
})

test('keeps the list when storage reports an error', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  mockStore.sites = { 'https://a.example': { timestamp: 1 } }
  mockStore.lastError = { message: 'denied' }
  render(<SettingsConnections />)

  expect(row()).toHaveTextContent('No sites connected')
  expect(consoleError).toHaveBeenCalledWith('[Mojito] Storage get error:', {
    message: 'denied',
  })
  consoleError.mockRestore()
})

test('treats missing storage data as no sites', () => {
  mockStore.sites = undefined
  render(<SettingsConnections />)
  expect(row()).toHaveTextContent('No sites connected')
})

test('follows changes to connected sites only', () => {
  render(<SettingsConnections />)
  expect(mockStore.listeners).toHaveLength(1)

  mockStore.sites = { 'https://a.example': { timestamp: 1 } }
  act(() => mockStore.listeners[0]({ other: {} }, 'local'))
  act(() => mockStore.listeners[0]({ connectedSites: {} }, 'sync'))
  expect(row()).toHaveTextContent('No sites connected')

  act(() => mockStore.listeners[0]({ connectedSites: {} }, 'local'))
  expect(row()).toHaveTextContent('1 site connected')
})

test('stops listening when it goes away and closes its sheet', () => {
  const { unmount } = render(<SettingsConnections />)
  fireEvent.click(row())
  expect(
    screen.getByText('Connected sites', { selector: 'div' }),
  ).toBeInTheDocument()

  fireEvent.click(document.querySelector('.backdrop') as Element)
  expect(
    screen.queryByText('No websites are connected to your wallet yet.'),
  ).not.toBeInTheDocument()

  unmount()
  expect(mockStore.listeners).toHaveLength(0)
})

test('keeps undated connections after dated ones', () => {
  mockStore.sites = {
    'https://first-undated.example': {},
    'https://dated.example': { timestamp: 5 },
    'https://second-undated.example': { timestamp: 0 },
  }
  render(<SettingsConnections />)
  fireEvent.click(row())

  const items = screen.getAllByRole('listitem')
  expect(items[0]).toHaveTextContent('dated.example')
  expect(items.map((item) => item.textContent)).toHaveLength(3)
})
