import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import LegacySendRedirect from './LegacySendRedirect'

let location
const Where = () => {
  location = useLocation()
  return null
}

test('sends an old send address to the send flow with its asset', () => {
  render(
    <MemoryRouter initialEntries={['/wallet/Bitcoin/send-btc-transaction']}>
      <Routes>
        <Route
          path="/wallet/:coinType/send-btc-transaction"
          element={<LegacySendRedirect />}
        />
        <Route
          path="/send"
          element={<Where />}
        />
      </Routes>
    </MemoryRouter>,
  )

  expect(location.pathname).toBe('/send')
  expect(location.state).toEqual({ asset: 'Bitcoin' })
})
