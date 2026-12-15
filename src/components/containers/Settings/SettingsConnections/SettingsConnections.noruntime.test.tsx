import { fireEvent, render, screen } from '@testing-library/react'

jest.mock('@Browser', () => ({
  Browser: {
    storage: {
      local: {
        get: (_keys: string[], callback: (data: any) => void) =>
          callback({
            connectedSites: { 'https://a.example': { timestamp: 1 } },
          }),
      },
    },
  },
}))

import SettingsConnections from './SettingsConnections'

test('lists sites without messaging and cannot disconnect them', () => {
  render(<SettingsConnections />)
  fireEvent.click(screen.getByTestId('settings-connections'))

  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

  expect(screen.getByTestId('settings-connections')).toHaveTextContent(
    '1 site connected',
  )
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
})
