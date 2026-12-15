import { render, screen } from '@testing-library/react'
import WalletAvatar, { avatarVariantOf, walletSweep } from './WalletAvatar'

test('draws the swatch at the given size and wraps variants', () => {
  const { rerender } = render(
    <WalletAvatar
      variant={0}
      size={40}
      radius={14}
    />,
  )
  const first = screen.getByTestId('wallet-avatar')
  expect(first).toHaveStyle({ width: '40px', height: '40px' })
  expect(first.style.borderRadius).toBe('14px')
  expect(first).toHaveAttribute('aria-hidden', 'true')
  const firstBackground = first.style.background
  rerender(<WalletAvatar variant={3} />)
  expect(screen.getByTestId('wallet-avatar').style.background).toBe(
    firstBackground,
  )
})

test('defaults to the first sweep at 36px with a 12px radius', () => {
  render(<WalletAvatar />)
  const avatar = screen.getByTestId('wallet-avatar')
  expect(avatar).toHaveStyle({ width: '36px', height: '36px' })
  expect(avatar.style.borderRadius).toBe('12px')
  expect(avatar.style.background).toContain('conic-gradient')
})

test('gives each of three variants its own sweep and folds negatives', () => {
  const sweeps = [0, 1, 2].map(walletSweep)
  expect(new Set(sweeps).size).toBe(3)
  expect(walletSweep(-1)).toBe(sweeps[1])
  expect(walletSweep(5)).toBe(sweeps[2])
})

test('derives a stable variant from an id', () => {
  expect(avatarVariantOf('ab')).toBe(97 + 98)
  expect(avatarVariantOf(7)).toBe(55)
  expect(avatarVariantOf(null)).toBe(0)
  expect(avatarVariantOf(undefined)).toBe(0)
})
