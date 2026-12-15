import { render, screen } from '@testing-library/react'
import TokenBadge, { badgeOfAsset } from './TokenBadge'

test('picks the mobile badge for each kind of holding', () => {
  expect(badgeOfAsset({ symbol: 'BTC', type: 'coin' })).toEqual({
    color: 'var(--mo-chain-btc)',
    label: '₿',
    mark: false,
  })
  expect(badgeOfAsset({ symbol: 'ML', type: 'coin' })).toEqual({
    color: 'var(--mo-chain-ml)',
    label: null,
    mark: true,
  })
  expect(badgeOfAsset({ symbol: 'OHFORF', type: 'token' }).label).toBe('OHF')
})

test('a token named like a coin still gets its ticker badge', () => {
  expect(badgeOfAsset({ symbol: 'ML', type: 'token' }).label).toBe('ML')
})

test('a token shows its ticker without the Mintlayer mark', () => {
  render(<TokenBadge {...badgeOfAsset({ symbol: 'OHFORF', type: 'token' })} />)
  expect(screen.getByTestId('token-badge')).toHaveTextContent('OHF')
  expect(screen.getByTestId('token-badge').querySelector('svg')).toBeNull()
})

test('the native coin shows the Mintlayer mark', () => {
  render(<TokenBadge {...badgeOfAsset({ symbol: 'ML', type: 'coin' })} />)
  expect(screen.getByTestId('token-badge').querySelector('svg')).not.toBeNull()
})

test('a coin that is neither BTC nor ML gets its ticker', () => {
  expect(badgeOfAsset({ symbol: 'DOGE', type: 'coin' })).toEqual({
    color: 'var(--mo-chain-ml)',
    label: 'DOG',
    mark: false,
  })
  expect(badgeOfAsset({ symbol: 'BTC', type: 'token' })).toEqual({
    color: 'var(--mo-chain-ml)',
    label: 'BTC',
    mark: false,
  })
})

test('a holding without a symbol falls back to a question mark', () => {
  expect(badgeOfAsset({ symbol: '' }).label).toBe('?')
})

test('draws the row size by default and the hero size on request', () => {
  const { rerender } = render(
    <TokenBadge
      color="red"
      label="OHF"
      mark={false}
    />,
  )
  const badge = screen.getByTestId('token-badge')
  expect(badge).toHaveStyle({
    width: '40px',
    height: '40px',
    background: 'red',
  })
  expect(screen.getByText('OHF')).toHaveClass('label')

  rerender(
    <TokenBadge
      color="red"
      label="OHF"
      mark={false}
      size="hero"
    />,
  )
  expect(screen.getByTestId('token-badge')).toHaveStyle({ width: '52px' })
  expect(screen.getByText('OHF')).toHaveClass('labelHero')
})

test('sizes the mark alone or under a label', () => {
  const { rerender } = render(
    <TokenBadge
      color="green"
      label={null}
      mark
    />,
  )
  const alone = screen.getByTestId('token-badge').querySelector('svg')
  expect(alone).toHaveAttribute('height', '17')
  expect(Number(alone?.getAttribute('width'))).toBeCloseTo(17.204, 3)

  rerender(
    <TokenBadge
      color="green"
      label="ML"
      mark
      size="hero"
    />,
  )
  const under = screen.getByTestId('token-badge').querySelector('svg')
  expect(under).toHaveAttribute('height', '12')
  expect(screen.getByText('ML')).toBeInTheDocument()
})

test('washes the Mintlayer colour into its lighter shade on request', () => {
  const { rerender } = render(
    <TokenBadge
      {...badgeOfAsset({ symbol: 'ML', type: 'coin' })}
      gradient
    />,
  )
  expect(screen.getByTestId('token-badge').style.background).toBe(
    'linear-gradient(135deg, var(--mo-chain-ml), var(--mo-chain-ml-light))',
  )

  rerender(<TokenBadge {...badgeOfAsset({ symbol: 'ML', type: 'coin' })} />)
  expect(screen.getByTestId('token-badge').style.background).toBe(
    'var(--mo-chain-ml)',
  )

  rerender(
    <TokenBadge
      {...badgeOfAsset({ symbol: 'BTC', type: 'coin' })}
      gradient
    />,
  )
  expect(screen.getByTestId('token-badge').style.background).toBe(
    'var(--mo-chain-btc)',
  )
})
