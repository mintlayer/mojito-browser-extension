import { render, screen, fireEvent } from '@testing-library/react'
import SettingsAppearance from './SettingsAppearance'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-palette')
  document.documentElement.removeAttribute('data-scheme')
})

test('picks a look, applies it and shows it on the row', () => {
  render(<SettingsAppearance />)
  fireEvent.click(screen.getByTestId('settings-appearance'))
  fireEvent.click(screen.getByRole('radio', { name: /Espresso/ }))

  expect(document.documentElement.getAttribute('data-palette')).toBe('brown')
  expect(document.documentElement.getAttribute('data-scheme')).toBe('dark')
  expect(screen.getByTestId('settings-appearance')).toHaveTextContent(
    'Espresso',
  )
  expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
})

test('closes the picker without changing the look', () => {
  render(<SettingsAppearance />)
  const before = screen.getByTestId('settings-appearance').textContent
  fireEvent.click(screen.getByTestId('settings-appearance'))
  expect(screen.getByRole('radiogroup')).toBeInTheDocument()

  fireEvent.click(document.querySelector('.backdrop') as Element)

  expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  expect(screen.getByTestId('settings-appearance').textContent).toBe(before)
  expect(document.documentElement.hasAttribute('data-scheme')).toBe(false)
})
