import { render, screen } from '@testing-library/react'
import HoldingHero from './HoldingHero'

const props = {
  badge: { color: 'var(--mo-chain-ml)', label: null, mark: true },
  balance: '162.596',
  symbol: 'ML',
  worth: '$0.44',
  change: { text: '-3.57%', tone: 'down' as const },
  hidden: false,
}

test('shows what is held, what it is worth and how it moved', () => {
  render(<HoldingHero {...props} />)

  expect(screen.getByTestId('holding-balance')).toHaveTextContent('162.596 ML')
  expect(screen.getByLabelText('Balance 162.596 ML')).toBeInTheDocument()
  expect(screen.getByTestId('holding-worth')).toHaveTextContent('$0.44')
  expect(screen.getByTestId('change-chip')).toHaveTextContent('24h-3.57%')
  expect(screen.getByTestId('token-badge').style.background).toContain(
    'linear-gradient',
  )
})

test('masks the figures when amounts are hidden', () => {
  render(
    <HoldingHero
      {...props}
      hidden
    />,
  )

  expect(screen.getByTestId('holding-balance')).toHaveTextContent('•••••• ML')
  expect(screen.getByLabelText('Balance hidden')).toBeInTheDocument()
  expect(screen.getByTestId('holding-worth')).toHaveTextContent('•••')
})

test('leaves out the worth and the change nobody can give', () => {
  render(
    <HoldingHero
      {...props}
      worth={null}
      change={null}
    />,
  )

  expect(screen.queryByTestId('holding-worth')).not.toBeInTheDocument()
  expect(screen.queryByTestId('change-chip')).not.toBeInTheDocument()
})
