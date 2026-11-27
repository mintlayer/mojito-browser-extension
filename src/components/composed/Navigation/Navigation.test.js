import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Navigation from './Navigation.tsx'
import { AccountContext, MintlayerContext } from '@Contexts'

// Mock the chrome object
global.chrome = {
  runtime: {
    getURL: jest.fn((path) => `chrome-extension://mocked-id/${path}`),
  },
}

const memoryRouterFeature = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
  v7_partialHydration: true,
}

const mockNavigate = jest.fn()
jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useNavigate: () => mockNavigate,
}))

const mockIsAccountUnlocked = jest.fn()
const mockLogout = jest.fn()
const mockSetSliderMenuOpen = jest.fn()

const renderWithProviders = (
  ui,
  { providerProps, mintlayerProviderProps, ...renderOptions },
) => {
  return render(
    <MemoryRouter future={memoryRouterFeature}>
      <AccountContext.Provider {...providerProps}>
        <MintlayerContext.Provider {...mintlayerProviderProps}>
          {ui}
        </MintlayerContext.Provider>
      </AccountContext.Provider>
    </MemoryRouter>,
    renderOptions,
  )
}

describe('Navigation Component', () => {
  let providerProps
  let mintlayerProviderProps

  beforeEach(() => {
    providerProps = {
      value: {
        isAccountUnlocked: mockIsAccountUnlocked,
        logout: mockLogout,
        isExtended: false,
        sliderMenuOpen: false,
        setSliderMenuOpen: mockSetSliderMenuOpen,
        // the chrome derives from the LIVE session state: an unlocked
        // fixture must present a live session, not just the route snapshot
        addresses: { mlAddresses: ['address'] },
      },
    }

    mintlayerProviderProps = {
      value: {
        setAllDataFetching: jest.fn(),
      },
    }
  })

  test('renders navigation items when account is unlocked', () => {
    mockIsAccountUnlocked.mockReturnValue(true)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.getByTestId('navigation-logout')).toBeInTheDocument()
  })

  test('renders navigation items when account is locked', () => {
    mockIsAccountUnlocked.mockReturnValue(false)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    expect(screen.getByText('Login')).toBeInTheDocument()
    expect(screen.getByText('Create/Restore Wallet')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.queryByTestId('navigation-logout')).not.toBeInTheDocument()
  })

  test('does not render the old Bitcoin/Mintlayer wallet menu entries', () => {
    mockIsAccountUnlocked.mockReturnValue(true)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    expect(screen.queryByText('Bitcoin Wallet')).not.toBeInTheDocument()
    expect(screen.queryByText('Mintlayer Wallet')).not.toBeInTheDocument()
  })

  test('clicking on Dashboard navigates to /dashboard', () => {
    mockIsAccountUnlocked.mockReturnValue(true)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    fireEvent.click(screen.getByText('Dashboard'))
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard')
  })

  test('clicking on Settings navigates to /settings', () => {
    mockIsAccountUnlocked.mockReturnValue(true)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    fireEvent.click(screen.getByText('Settings'))
    expect(mockNavigate).toHaveBeenCalledWith('/settings')
  })

  test('clicking on Login navigates to /', () => {
    mockIsAccountUnlocked.mockReturnValue(false)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    fireEvent.click(screen.getByText('Login'))
    expect(mockNavigate).toHaveBeenCalledWith('/')
  })

  test('clicking on Create/Restore Wallet navigates to /create-restore', () => {
    mockIsAccountUnlocked.mockReturnValue(false)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    fireEvent.click(screen.getByText('Create/Restore Wallet'))
    expect(mockNavigate).toHaveBeenCalledWith('/create-restore')
  })

  test('clicking on Expand view opens a new window', () => {
    global.open = jest.fn()

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    fireEvent.click(screen.getByTestId('navigation-expand-view'))
    expect(global.open).toHaveBeenCalled()
  })

  test('clicking on Logout calls logout function and navigates to /', () => {
    mockIsAccountUnlocked.mockReturnValue(true)

    renderWithProviders(<Navigation />, {
      providerProps,
      mintlayerProviderProps,
    })

    fireEvent.click(screen.getByTestId('navigation-logout'))
    expect(mockLogout).toHaveBeenCalled()
    expect(mockNavigate).toHaveBeenCalledWith('/')
  })
})

describe('Navigation active item', () => {
  const renderAt = (path, unlocked) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <AccountContext.Provider
          value={{
            isAccountUnlocked: () => unlocked,
            logout: jest.fn(),
            isExtended: true,
            sliderMenuOpen: false,
            setSliderMenuOpen: jest.fn(),
            addresses: unlocked ? { mlAddresses: ['address'] } : null,
          }}
        >
          <MintlayerContext.Provider value={{ setAllDataFetching: jest.fn() }}>
            <Navigation />
          </MintlayerContext.Provider>
        </AccountContext.Provider>
      </MemoryRouter>,
    )

  const active = () =>
    Array.from(document.querySelectorAll('.navigationItemActive')).map(
      (item) => item.textContent,
    )

  test.each([
    ['/', ['Login']],
    ['/set-account-password', ['Login']],
    ['/create-restore', ['Create/Restore Wallet']],
    ['/set-account', ['Create/Restore Wallet']],
    ['/restore-account', ['Create/Restore Wallet']],
    ['/settings', ['Settings']],
    ['/settings-other', []],
  ])('a locked wallet on %s highlights %p', (path, expected) => {
    renderAt(path, false)
    expect(active()).toEqual(expected)
  })

  test.each([
    ['/dashboard', ['Dashboard']],
    ['/dashboard/more', ['Dashboard']],
    ['/settings', ['Settings']],
    ['/activity', []],
  ])('an open wallet on %s highlights %p', (path, expected) => {
    renderAt(path, true)
    expect(active()).toEqual(expected)
  })

  test('draws the login and wallet entries with the shared icons', () => {
    renderAt('/', false)
    expect(screen.getByTestId('icon-lock')).toBeInTheDocument()
    expect(screen.getByTestId('icon-wallet')).toBeInTheDocument()
  })
})

describe('Navigation menu behaviour', () => {
  const renderMenu = (props = {}, value = {}) => {
    const context = {
      isAccountUnlocked: () => true,
      logout: jest.fn(),
      isExtended: false,
      sliderMenuOpen: true,
      setSliderMenuOpen: jest.fn(),
      addresses: { mlAddresses: ['address'] },
      ...value,
    }
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AccountContext.Provider value={context}>
          <MintlayerContext.Provider value={{ setAllDataFetching: jest.fn() }}>
            <Navigation {...props} />
          </MintlayerContext.Provider>
        </AccountContext.Provider>
      </MemoryRouter>,
    )
    return context
  }

  afterEach(() => {
    delete global.browser
    delete process.env.REACT_APP_CONFIG_NAME
  })

  test('closes the open slider after a pick', () => {
    const context = renderMenu()
    fireEvent.click(screen.getByText('Settings'))
    expect(mockNavigate).toHaveBeenCalledWith('/settings')
    expect(context.setSliderMenuOpen).toHaveBeenCalledWith(false)
  })

  test('leaves the slider alone where the menu is not a slider', () => {
    const context = renderMenu({ toggleMenu: false })
    fireEvent.click(screen.getByText('Settings'))
    fireEvent.click(screen.getByTestId('navigation-logout'))
    expect(mockNavigate).toHaveBeenCalledWith('/settings')
    expect(context.setSliderMenuOpen).not.toHaveBeenCalled()
  })

  test('opens the full tab through the Firefox runtime when it is there', () => {
    global.open = jest.fn()
    global.browser = {
      runtime: { getURL: jest.fn(() => 'moz-extension://id/wallet.html') },
    }
    renderMenu()

    fireEvent.click(screen.getByTestId('navigation-expand-view'))

    expect(global.open).toHaveBeenCalledWith(
      'moz-extension://id/wallet.html',
      '_blank',
    )
  })

  test('offers no expand entry inside the full tab', () => {
    renderMenu({}, { isExtended: true })
    expect(
      screen.queryByTestId('navigation-expand-view'),
    ).not.toBeInTheDocument()
  })

  test('lists the developer pages outside production only', () => {
    renderMenu()
    expect(screen.getByText('Connection Page')).toBeInTheDocument()
    expect(screen.getByText('Test Sign Challenge')).toBeInTheDocument()
  })

  test('hides the developer pages in production', () => {
    process.env.REACT_APP_CONFIG_NAME = 'production'
    renderMenu()
    expect(screen.queryByText('Connection Page')).not.toBeInTheDocument()
    expect(screen.queryByText('Test Sign Transaction')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Test Sign Bitcoin Transaction'),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Test Sign Challenge')).not.toBeInTheDocument()
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
  })

  test('falls back to the locked menu when the session is gone', () => {
    renderMenu({}, { addresses: null })
    expect(screen.getByText('Login')).toBeInTheDocument()
    expect(screen.queryByTestId('navigation-logout')).not.toBeInTheDocument()
  })
})
