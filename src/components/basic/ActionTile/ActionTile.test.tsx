import { render, screen, fireEvent } from '@testing-library/react'
import ActionTile from './ActionTile'

test('shows its label and icon and takes a press', () => {
  const onClick = jest.fn()
  render(
    <ActionTile
      icon="arrow_up"
      label="Send"
      variant="filled"
      onClick={onClick}
      dataTestId="quick-send"
    />,
  )
  expect(screen.getByText('Send')).toBeInTheDocument()
  expect(screen.getByTestId('icon-arrow_up')).toBeInTheDocument()
  fireEvent.click(screen.getByTestId('quick-send'))
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('is an outlined button with the default stroke unless told otherwise', () => {
  const { rerender } = render(
    <ActionTile
      icon="swap"
      label="Swap"
      dataTestId="tile"
    />,
  )
  const tile = screen.getByTestId('tile')
  expect(tile).toHaveAttribute('type', 'button')
  expect(tile.className).toBe('tile outlined')
  expect(screen.getByTestId('icon-swap')).toHaveAttribute('stroke-width', '2.1')
  expect(screen.getByTestId('icon-swap')).toHaveAttribute('width', '21')

  rerender(
    <ActionTile
      icon="swap"
      label="Swap"
      variant="filled"
      dimmed
      stroke={1.5}
      dataTestId="tile"
    />,
  )
  expect(screen.getByTestId('tile').className).toBe('tile filled dimmed')
  expect(screen.getByTestId('icon-swap')).toHaveAttribute('stroke-width', '1.5')
})
