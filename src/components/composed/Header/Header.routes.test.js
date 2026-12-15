import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext, SettingsContext } from '@Contexts'

import Header from './Header.tsx'

jest.mock('@ComposedComponents', () => ({
  UpdateButton: () => <div data-testid="update-button" />,
  Navigation: () => <nav data-testid="navigation" />,
  SliderMenu: ({ isOpen, onClose, children }) => (
    <div
      data-testid="slider-menu"
      data-open={String(!!isOpen)}
    >
      <button
        data-testid="slider-close"
        onClick={onClose}
      />
      {children}
    </div>
  ),
}))

let location

const Where = () => {
  location = useLocation()
  return null
}

const renderHeader = (path, overrides = {}, history = ['/previous']) => {
  const value = {
    isAccountUnlocked: () => true,
    addresses: { mlAddresses: ['address'] },
    sliderMenuOpen: false,
    setSliderMenuOpen: jest.fn(),
    customBackAction: null,
    ...overrides,
  }
  render(
    <AccountContext.Provider value={value}>
      <SettingsContext.Provider value={{ networkType: 'mainnet' }}>
        <MemoryRouter initialEntries={[...history, path]}>
          <Routes>
            <Route
              path="*"
              element={
                <>
                  <Where />
                  <Header />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )
  return value
}

const back = () => fireEvent.click(screen.getAllByTestId('button')[0])

test('draws nothing on the welcome screen', () => {
  renderHeader('/')
  expect(screen.queryByTestId('header-container')).not.toBeInTheDocument()
})

test('hides the back button on the dashboard', () => {
  renderHeader('/dashboard')
  expect(screen.getAllByTestId('button')[0].parentElement).toHaveClass(
    'invisible',
  )
})

test('shows the back button elsewhere', () => {
  renderHeader('/activity')
  expect(screen.getAllByTestId('button')[0].parentElement).not.toHaveClass(
    'invisible',
  )
})

test.each([
  '/create-restore',
  '/set-account-password',
  '/set-account',
  '/restore-account',
])('leaves the logo off %s', (path) => {
  renderHeader(path)
  expect(screen.queryByTestId('logo-container')).not.toBeInTheDocument()
  expect(screen.queryByTestId('update-button')).not.toBeInTheDocument()
})

test('shows the logo and the refresh button in an unlocked session', () => {
  renderHeader('/activity')
  expect(screen.getByTestId('update-button')).toBeInTheDocument()
  expect(screen.getByTestId('logo-container')).toBeInTheDocument()
  expect(screen.getAllByTestId('button')).toHaveLength(1)
})

test.each([
  ['a locked wallet', { isAccountUnlocked: () => false }],
  ['a cleared session', { addresses: null }],
])('offers settings instead of refresh for %s', (_, overrides) => {
  renderHeader('/activity', overrides)
  expect(screen.queryByTestId('update-button')).not.toBeInTheDocument()

  expect(screen.getAllByTestId('button')).toHaveLength(2)
  fireEvent.click(screen.getAllByTestId('button')[1])
  expect(location.pathname).toBe('/settings')
})

test.each([
  ['a coin page', '/wallet/Bitcoin', '/dashboard'],
  ['the staking page', '/wallet/Mintlayer/staking', '/dashboard'],
  ['settings in a session', '/settings', '/dashboard'],
])('goes back from %s to the dashboard', (_, path, target) => {
  renderHeader(path)
  back()
  expect(location.pathname).toBe(target)
})

test('goes back from settings to the welcome screen without a session', () => {
  renderHeader('/settings', { addresses: null })
  back()
  expect(location.pathname).toBe('/')
})

test('lets a page take over the back button', () => {
  const customBackAction = jest.fn()
  renderHeader('/wallet/Mintlayer/order-swap', { customBackAction })
  back()
  expect(customBackAction).toHaveBeenCalledTimes(1)
  expect(location.pathname).toBe('/wallet/Mintlayer/order-swap')
})

test('otherwise goes back in history', () => {
  renderHeader('/wallet/Mintlayer/address')
  back()
  expect(location.pathname).toBe('/previous')
})

test('opens and closes the menu', () => {
  const value = renderHeader('/activity', { sliderMenuOpen: true })
  expect(screen.getByTestId('slider-menu')).toHaveAttribute('data-open', 'true')
  expect(screen.getByTestId('navigation')).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('header-menu-button'))
  expect(value.setSliderMenuOpen).toHaveBeenCalledWith(true)

  act(() => {
    screen.getByTestId('slider-close').click()
  })
  expect(value.setSliderMenuOpen).toHaveBeenCalledWith(false)
})

describe('in the wide view', () => {
  const header = () => screen.getByTestId('header-container')

  test.each([
    '/dashboard',
    '/activity',
    '/staking',
    '/settings',
    '/wallet/Mintlayer/order-swap',
  ])('leaves %s to the tab bar', (path) => {
    renderHeader(path)
    expect(header()).toHaveClass('wideBare')
  })

  test('leaves the receive page bare, as a tab page is', () => {
    renderHeader('/receive')
    expect(header()).toHaveClass('wideBare')
  })

  test('keeps the header on the receive page once the session is gone', () => {
    renderHeader('/receive', { addresses: null })
    expect(header()).not.toHaveClass('wideBare')
  })

  test('keeps the header on a page inside a section', () => {
    renderHeader('/asset/Bitcoin')
    expect(header()).not.toHaveClass('wideBare')
  })

  test('keeps the header while a tab page runs its own back step', () => {
    renderHeader('/wallet/Mintlayer/order-swap', {
      customBackAction: jest.fn(),
    })
    expect(header()).not.toHaveClass('wideBare')
  })

  test('keeps the header while the wallet is locked', () => {
    renderHeader('/settings', { isAccountUnlocked: () => false })
    expect(header()).not.toHaveClass('wideBare')
  })

  test('keeps the header once the session is gone', () => {
    renderHeader('/settings', { addresses: null })
    expect(header()).not.toHaveClass('wideBare')
  })
})
