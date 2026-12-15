import { render, screen } from '@testing-library/react'

import SuccessTile from './SuccessTile'

test('draws a large accent tick', () => {
  render(<SuccessTile />)

  expect(screen.getByTestId('success-tile')).toHaveClass('tile')
  const tick = screen.getByTestId('icon-check')
  expect(tick).toHaveAttribute('width', '54')
  expect(tick).toHaveAttribute('stroke', 'var(--mo-accent)')
  expect(tick).toHaveAttribute('stroke-width', '2.4')
})
