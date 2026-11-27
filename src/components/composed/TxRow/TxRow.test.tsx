import { render, screen } from '@testing-library/react'
import { Portfolio } from '@Helpers'
import TxRow from './TxRow'

const tx = {
  type: 'receive' as const,
  sym: 'BTC',
  amount: 0.0052,
  when: 'Today, 09:14',
  status: 'Confirming',
  conf: '2/6',
}

test('renders title, signed amount and a pending status', () => {
  render(<TxRow t={tx} />)
  expect(screen.getByText('Received BTC')).toBeInTheDocument()
  expect(screen.getByText('+0.0052 BTC')).toBeInTheDocument()
  expect(screen.getByText('Confirming')).toHaveClass('pending')
  expect(screen.getByText('Today, 09:14 · 2/6 conf')).toBeInTheDocument()
  expect(screen.getByTestId('icon-arrow_dn')).toBeInTheDocument()
})

test('renders outgoing amounts with a minus sign', () => {
  render(<TxRow t={{ ...tx, type: 'send', sym: 'ML', amount: 120 }} />)
  expect(screen.getByText('Sent ML')).toBeInTheDocument()
  expect(screen.getByText('-120 ML')).toBeInTheDocument()
  expect(screen.getByTestId('icon-arrow_up')).toBeInTheDocument()
})

test('a confirmed movement shows its worth instead of a status', () => {
  render(
    <TxRow t={{ ...tx, status: 'Confirmed', conf: undefined, usd: 512.3 }} />,
  )
  expect(screen.queryByText('Confirmed')).not.toBeInTheDocument()
  expect(screen.getByText('$512.30')).toBeInTheDocument()
})

test('draws the swap glyph for a swap', () => {
  render(<TxRow t={{ ...tx, type: 'swap', sym: 'ML' }} />)
  expect(screen.getByText('Swapped')).toBeInTheDocument()
  expect(screen.getByTestId('icon-swap')).toBeInTheDocument()
})

test('renders the NFT name for nft type', () => {
  render(
    <TxRow
      t={{ ...tx, type: 'nft', name: 'Cryptobeat #341', amount: undefined }}
    />,
  )
  expect(screen.getByText('Cryptobeat #341')).toBeInTheDocument()
})

test.each([
  ['mint', { sym: 'ML' }, 'Minted ML', '+5 ML'],
  ['burn', { sym: 'ML' }, 'Burned ML', '-5 ML'],
  ['dapp', { sym: 'ML', to: 'Bridge' }, 'dApp payment · Bridge', '-5 ML'],
  ['dapp', { sym: 'ML' }, 'dApp payment', '-5 ML'],
  ['unknown', { sym: 'ML' }, 'Sent ML', '-5 ML'],
])('titles a %s movement', (type, extra, title, amount) => {
  render(
    <TxRow
      t={{
        ...tx,
        ...extra,
        type: type as 'send',
        amount: 5,
        status: undefined,
        conf: undefined,
      }}
    />,
  )
  expect(screen.getByText(title)).toBeInTheDocument()
  expect(screen.getByText(amount)).toBeInTheDocument()
})

test('a dApp payment carries the stake glyph and an NFT comes in', () => {
  const { rerender } = render(<TxRow t={{ ...tx, type: 'dapp' }} />)
  expect(screen.getByTestId('icon-stake')).toBeInTheDocument()

  rerender(<TxRow t={{ ...tx, type: 'nft', name: 'Beat' }} />)
  expect(screen.getByText('NFT received')).toBeInTheDocument()
  expect(screen.getByTestId('icon-arrow_dn')).toBeInTheDocument()
})

test('masks the amount and worth of a hidden movement', () => {
  render(
    <TxRow
      t={{ ...tx, hidden: true, status: 'Confirmed', usd: 10, type: 'nft' }}
    />,
  )
  expect(screen.getByText(Portfolio.MASK_AMOUNT)).toBeInTheDocument()
  expect(screen.getByText(Portfolio.MASK_WORTH)).toBeInTheDocument()
})

test('stands in for an unknown amount and leaves the meta empty', () => {
  render(
    <TxRow
      t={{
        type: 'send',
        sym: 'BTC',
        status: 'Confirmed',
      }}
    />,
  )
  expect(screen.getByText(Portfolio.UNKNOWN_FIGURE)).toBeInTheDocument()
  const row = screen.getByTestId('design-tx-row')
  expect(row.querySelector('.meta')).toBeNull()
  expect(row.querySelector('.caption')).toHaveTextContent(/^$/)
  expect(row.querySelector('.caption')).toHaveClass('muted')
})

test('tones a failed movement down and a settled one flat', () => {
  const { rerender } = render(<TxRow t={{ ...tx, status: 'Failed' }} />)
  expect(screen.getByText('Failed')).toHaveClass('down')
  expect(
    screen.getByTestId('design-tx-row').querySelector('.pending'),
  ).toBeNull()

  rerender(<TxRow t={{ ...tx, status: undefined, usd: 3 }} />)
  expect(screen.getByText('$3.00')).toHaveClass('flat')
})

test('passes the click through', () => {
  const onClick = jest.fn()
  render(<TxRow t={{ ...tx, onClick }} />)
  screen.getByTestId('design-tx-row').click()
  expect(onClick).toHaveBeenCalledTimes(1)
})
