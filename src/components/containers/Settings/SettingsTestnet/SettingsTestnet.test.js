import { render, screen, fireEvent } from '@testing-library/react'

import SettingsTestnet from './SettingsTestnet.tsx'
import { SettingsContext, MintlayerContext, AccountContext } from '@Contexts'
import { BrowserRouter } from 'react-router'

const renderRow = (networkType = 'mainnet') => {
  const handlers = {
    toggleNetworkType: jest.fn(),
    logout: jest.fn(),
    setAllDataFetching: jest.fn(),
  }
  render(
    <AccountContext.Provider value={{ logout: handlers.logout }}>
      <SettingsContext.Provider
        value={{ networkType, toggleNetworkType: handlers.toggleNetworkType }}
      >
        <MintlayerContext.Provider
          value={{ setAllDataFetching: handlers.setAllDataFetching }}
        >
          <BrowserRouter>
            <SettingsTestnet />
          </BrowserRouter>
        </MintlayerContext.Provider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )
  return handlers
}

test('shows the active network on the row', () => {
  renderRow('testnet')
  expect(screen.getByTestId('settings-testnet')).toHaveTextContent('Testnet')
})

test('switching to the other network signs out', () => {
  const { toggleNetworkType, logout, setAllDataFetching } = renderRow()
  fireEvent.click(screen.getByTestId('settings-testnet'))
  fireEvent.click(screen.getByRole('radio', { name: /Testnet/ }))
  expect(setAllDataFetching).toHaveBeenCalledWith(false)
  expect(toggleNetworkType).toHaveBeenCalled()
  expect(logout).toHaveBeenCalled()
})

test('picking the network already active changes nothing', () => {
  const { toggleNetworkType, logout } = renderRow()
  fireEvent.click(screen.getByTestId('settings-testnet'))
  fireEvent.click(screen.getByRole('radio', { name: /Mainnet/ }))
  expect(toggleNetworkType).not.toHaveBeenCalled()
  expect(logout).not.toHaveBeenCalled()
})

test('closing the picker keeps the network', () => {
  const { toggleNetworkType, logout } = renderRow()
  fireEvent.click(screen.getByTestId('settings-testnet'))

  fireEvent.click(document.querySelector('.backdrop'))

  expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  expect(toggleNetworkType).not.toHaveBeenCalled()
  expect(logout).not.toHaveBeenCalled()
  expect(screen.getByTestId('settings-testnet')).toHaveTextContent('Mainnet')
})
