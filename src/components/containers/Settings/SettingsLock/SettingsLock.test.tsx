import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import SettingsLock from './SettingsLock'
import { AccountContext, MintlayerContext } from '@Contexts'

test('locks the wallet the way logging out does', () => {
  const logout = jest.fn()
  const setAllDataFetching = jest.fn()
  render(
    <AccountContext.Provider value={{ logout }}>
      <MintlayerContext.Provider value={{ setAllDataFetching }}>
        <MemoryRouter>
          <SettingsLock />
        </MemoryRouter>
      </MintlayerContext.Provider>
    </AccountContext.Provider>,
  )
  fireEvent.click(screen.getByTestId('settings-lock'))
  expect(setAllDataFetching).toHaveBeenCalledWith(false)
  expect(logout).toHaveBeenCalledTimes(1)
})
