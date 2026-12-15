import { render, screen } from '@testing-library/react'
import DirectionBadge from './DirectionBadge'

test('points down for incoming and up for outgoing', () => {
  const { rerender } = render(<DirectionBadge direction="in" />)
  expect(screen.getByTestId('icon-arrow_dn')).toBeInTheDocument()
  rerender(<DirectionBadge direction="out" />)
  expect(screen.getByTestId('icon-arrow_up')).toBeInTheDocument()
})

test('draws its own glyph for a swap or a stake', () => {
  const { rerender } = render(
    <DirectionBadge
      direction="out"
      kind="swap"
    />,
  )
  expect(screen.getByTestId('icon-swap')).toBeInTheDocument()
  rerender(
    <DirectionBadge
      direction="out"
      kind="stake"
    />,
  )
  expect(screen.getByTestId('icon-stake')).toBeInTheDocument()
})
