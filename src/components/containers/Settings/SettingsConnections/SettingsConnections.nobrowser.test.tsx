import { fireEvent, render, screen } from '@testing-library/react'

jest.mock('@Browser', () => ({ Browser: {} }))

import SettingsConnections from './SettingsConnections'

test('works without extension storage or messaging', () => {
  render(<SettingsConnections />)

  expect(screen.getByTestId('settings-connections')).toHaveTextContent(
    'No sites connected',
  )
  fireEvent.click(screen.getByTestId('settings-connections'))
  expect(
    screen.getByText('No websites are connected to your wallet yet.'),
  ).toBeInTheDocument()
})
