import { render, screen, fireEvent } from '@testing-library/react'

import Chip from './Chip'

test('renders a full-size labelled chip that reports clicks', () => {
  const onClick = jest.fn()
  render(
    <Chip
      label="Paste"
      onClick={onClick}
    />,
  )

  const chip = screen.getByTestId('chip')
  expect(chip).toHaveAttribute('type', 'button')
  expect(chip).toHaveTextContent('Paste')
  expect(chip).toHaveClass('chip')
  expect(chip).not.toHaveClass('compact')
  expect(chip).toBeEnabled()
  expect(screen.queryByTestId(/^icon-/)).not.toBeInTheDocument()

  fireEvent.click(chip)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('sizes its icon to the chip', () => {
  const { rerender } = render(
    <Chip
      label="Paste"
      icon="copy"
    />,
  )
  expect(screen.getByTestId('icon-copy')).toHaveAttribute('width', '15')

  rerender(
    <Chip
      label="Paste"
      icon="copy"
      compact
      dataTestId="paste"
    />,
  )
  expect(screen.getByTestId('paste')).toHaveClass('compact')
  expect(screen.getByTestId('icon-copy')).toHaveAttribute('width', '14')
})

test('does not fire when disabled', () => {
  const onClick = jest.fn()
  render(
    <Chip
      label="used"
      disabled
      onClick={onClick}
    />,
  )

  fireEvent.click(screen.getByTestId('chip'))

  expect(screen.getByTestId('chip')).toBeDisabled()
  expect(onClick).not.toHaveBeenCalled()
})
