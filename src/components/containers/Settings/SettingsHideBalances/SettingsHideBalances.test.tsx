import { render, screen, fireEvent } from '@testing-library/react'
import SettingsHideBalances from './SettingsHideBalances'

beforeEach(() => localStorage.clear())

test('keeps the choice between visits', () => {
  const { unmount } = render(<SettingsHideBalances />)
  const toggle = screen.getByRole('switch', { name: 'Hide balances' })
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-checked', 'true')
  unmount()

  render(<SettingsHideBalances />)
  expect(screen.getByRole('switch', { name: 'Hide balances' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
})
