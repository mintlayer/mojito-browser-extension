import { render, screen, within } from '@testing-library/react'

import SettingsPage from './Settings.tsx'

jest.mock('@ContainerComponents', () => {
  const row = (name) => {
    const Row = () => <div data-testid={`row-${name}`} />
    return Row
  }
  return {
    Settings: {
      SettingsSection: ({ title, children }) => (
        <section data-testid={`group-${title}`}>
          <h2>{title}</h2>
          {children}
        </section>
      ),
      SettingsAppearance: row('appearance'),
      SettingsTestnet: row('network'),
      SettingsPasskey: row('passkey'),
      SettingsLock: row('lock'),
      SettingsHideBalances: row('hide-balances'),
      SettingsBackup: row('backup'),
      SettingsDelete: row('delete'),
      SettingsConnections: row('connections'),
      SettingsAbout: row('about'),
    },
  }
})

const rowsOf = (group) =>
  within(screen.getByTestId(`group-${group}`))
    .queryAllByTestId(/^row-/)
    .map((row) => row.dataset.testid.replace('row-', ''))

test('a locked wallet gets the general, wallet and about groups', () => {
  render(<SettingsPage />)

  expect(
    screen.getByRole('heading', { level: 1, name: 'Settings' }),
  ).toBeInTheDocument()
  expect(
    screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
  ).toEqual(['General', 'Wallet', 'About'])
  expect(rowsOf('General')).toEqual(['appearance', 'network'])
  expect(rowsOf('Wallet')).toEqual(['connections'])
  expect(rowsOf('About')).toEqual(['about'])
})

test('an unlocked wallet adds security, backup and delete', () => {
  render(<SettingsPage unlocked />)

  expect(
    screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
  ).toEqual(['General', 'Security', 'Wallet', 'About'])
  expect(rowsOf('Security')).toEqual(['passkey', 'lock', 'hide-balances'])
  expect(rowsOf('Wallet')).toEqual(['backup', 'delete', 'connections'])
})
