import { render, screen } from '@testing-library/react'

import { AppInfo } from '@Constants'
import { APP_VERSION } from '@Version'

import SettingsAbout from './SettingsAbout'

test('shows the version and links to the terms and support', () => {
  render(<SettingsAbout />)

  expect(screen.getByTestId('settings-version')).toHaveTextContent(APP_VERSION)
  expect(screen.getByRole('link', { name: /Terms & privacy/ })).toHaveAttribute(
    'href',
    AppInfo.PRIVACY_POLICY_URL,
  )
  expect(screen.getByRole('link', { name: /Support/ })).toHaveAttribute(
    'href',
    AppInfo.CONTACT_US_URL,
  )
})
