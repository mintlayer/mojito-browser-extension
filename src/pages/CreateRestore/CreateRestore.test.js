import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext } from '@Contexts'
import { LocalStorageService } from '@Storage'

import CreateRestorePage from './CreateRestore'

let location

const Where = () => {
  location = useLocation()
  return null
}

const renderWelcome = ({ isExtended = false } = {}) =>
  render(
    <AccountContext.Provider value={{ isExtended }}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <Where />
                <CreateRestorePage />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </AccountContext.Provider>,
  )

const create = () =>
  fireEvent.click(screen.getByRole('button', { name: /Create a new wallet/ }))

beforeEach(() => {
  localStorage.clear()
  window.open = jest.fn()
  delete global.browser
  global.chrome = {
    runtime: { getURL: jest.fn((path) => `chrome-ext://${path}`) },
  }
})

afterAll(() => {
  delete global.chrome
})

test('shows the mobile welcome', () => {
  renderWelcome()

  expect(screen.getByTestId('create-restore')).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { level: 1, name: 'Mojito' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('heading', {
      level: 2,
      name: 'A fresh way to hold Mintlayer assets',
    }),
  ).toBeInTheDocument()
  expect(
    screen.getByText(/Self-custody wallet for Bitcoin/),
  ).toBeInTheDocument()
  expect(screen.getByTestId('legal-footer')).toBeInTheDocument()
  expect(screen.getAllByTestId('icon-arrow_up_right')).toHaveLength(2)
})

test('opens the import flow in place', () => {
  renderWelcome()

  fireEvent.click(
    screen.getByRole('button', { name: /Import existing wallet/ }),
  )

  expect(location.pathname).toBe('/restore-account')
  expect(window.open).not.toHaveBeenCalled()
})

test('creates in place in a full tab', () => {
  renderWelcome({ isExtended: true })

  create()

  expect(location.pathname).toBe('/set-account')
  expect(window.open).not.toHaveBeenCalled()
})

test('moves creation to a full tab from the popup', () => {
  renderWelcome()

  create()

  expect(global.chrome.runtime.getURL).toHaveBeenCalledWith('wallet.html')
  expect(window.open).toHaveBeenCalledWith(
    'chrome-ext://wallet.html',
    '_blank',
    true,
  )
  expect(LocalStorageService.getItem('extendPath')).toBe('/set-account')
  expect(location.pathname).toBe('/')
})

test('uses the Firefox runtime when it is there', () => {
  global.browser = {
    runtime: { getURL: jest.fn(() => 'moz-ext://wallet.html') },
  }
  renderWelcome()

  create()

  expect(global.browser.runtime.getURL).toHaveBeenCalledWith('wallet.html')
  expect(global.chrome.runtime.getURL).not.toHaveBeenCalled()
  expect(window.open).toHaveBeenCalledWith(
    'moz-ext://wallet.html',
    '_blank',
    true,
  )
})
