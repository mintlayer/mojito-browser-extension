/**
 * @jest-environment-options {"url": "http://127.0.0.1:3000/"}
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext } from '@Contexts'

import CreateRestorePage from './CreateRestore'

test('creates in place on the dev server at port 3000', () => {
  let location
  const Where = () => {
    location = useLocation()
    return null
  }
  window.open = jest.fn()
  render(
    <AccountContext.Provider value={{ isExtended: false }}>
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

  fireEvent.click(screen.getByRole('button', { name: /Create a new wallet/ }))

  expect(location.pathname).toBe('/set-account')
  expect(window.open).not.toHaveBeenCalled()
})
