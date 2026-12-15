import { render, screen } from '@testing-library/react'
import PoolAvatar from './PoolAvatar'

test('shows the pool letters on a square sized to fit', () => {
  const { rerender } = render(<PoolAvatar initials="0V" />)
  const avatar = screen.getByTestId('pool-avatar')
  expect(avatar).toHaveTextContent('0V')
  expect(avatar).toHaveAttribute('aria-hidden', 'true')
  expect(avatar.style.width).toBe('40px')

  rerender(
    <PoolAvatar
      initials="QQ"
      size={46}
    />,
  )
  expect(screen.getByTestId('pool-avatar').style.width).toBe('46px')
})
