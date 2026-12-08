import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AccountContext, BitcoinContext, MintlayerContext } from '@Contexts'
import AddressPage from './AddressPage'

jest.mock('@Contexts', () => {
  const React = require('react')
  return {
    __esModule: true,
    AccountContext: React.createContext({}),
    BitcoinContext: React.createContext({}),
    MintlayerContext: React.createContext({}),
  }
})

test('direct address route hides addresses until the active account is verified', () => {
  render(
    <AccountContext.Provider
      value={{
        accountID: 'restored-account',
        recoveryPhraseVerified: false,
        recoveryPhraseVerifiedAccountID: 'restored-account',
      }}
    >
      <BitcoinContext.Provider value={{}}>
        <MintlayerContext.Provider value={{}}>
          <MemoryRouter initialEntries={['/wallet/Bitcoin/address']}>
            <Routes>
              <Route
                path="/wallet/:coinType/address"
                element={<AddressPage />}
              />
            </Routes>
          </MemoryRouter>
        </MintlayerContext.Provider>
      </BitcoinContext.Provider>
    </AccountContext.Provider>,
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    /Verify that you have safely backed up/,
  )
  expect(
    screen.getByRole('link', { name: /Review wallet backup in Settings/ }),
  ).toHaveAttribute('href', '/settings')
  expect(screen.queryByPlaceholderText('Search address or token id')).toBeNull()
})
