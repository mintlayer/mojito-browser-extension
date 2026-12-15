import { render, screen, fireEvent } from '@testing-library/react'
import Switch from './Switch'

test('reports the flipped value and exposes its state', () => {
  const onChange = jest.fn()
  render(
    <Switch
      label="Hide balances"
      checked={false}
      onChange={onChange}
    />,
  )
  const toggle = screen.getByRole('switch', { name: 'Hide balances' })
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  fireEvent.click(toggle)
  expect(onChange).toHaveBeenCalledWith(true)
})

test('a disabled switch takes no press', () => {
  const onChange = jest.fn()
  render(
    <Switch
      label="Passkey"
      checked
      disabled
      onChange={onChange}
    />,
  )
  fireEvent.click(screen.getByRole('switch'))
  expect(onChange).not.toHaveBeenCalled()
})
