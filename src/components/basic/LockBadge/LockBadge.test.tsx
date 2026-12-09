import { render, screen } from '@testing-library/react'
import LockBadge from './LockBadge'

test('draws a padlock in the lock colour', () => {
  render(<LockBadge />)
  expect(screen.getByTestId('lock-badge')).toBeInTheDocument()
  expect(screen.getByTestId('icon-lock')).toHaveAttribute(
    'stroke',
    'var(--mo-lock-fg)',
  )
})
