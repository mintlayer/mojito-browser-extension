import { render, screen } from '@testing-library/react'

import Toast from './Toast'

test('announces its message politely', () => {
  render(<Toast message="Order ID copied" />)

  const toast = screen.getByRole('status')
  expect(toast).toHaveTextContent('Order ID copied')
  expect(toast).toHaveAttribute('data-testid', 'toast')
})
