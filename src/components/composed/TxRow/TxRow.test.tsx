import { fireEvent, render, screen } from '@testing-library/react'
import { Portfolio } from '@Helpers'
import TxRow from './TxRow'

const tx = {
  kind: 'received',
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

test('renders outgoing amounts with a minus sign and separators', () => {
  render(<TxRow t={{ ...tx, kind: 'sent', sym: 'ML', amount: 1250.5 }} />)
  expect(screen.getByText('Sent ML')).toBeInTheDocument()
  expect(screen.getByText('-1,250.5 ML')).toBeInTheDocument()
  expect(screen.getByTestId('icon-arrow_up')).toBeInTheDocument()
})

test('prints a tiny amount in full rather than in exponent form', () => {
  render(<TxRow t={{ ...tx, sym: 'ML', amount: 0.00000001 }} />)
  expect(screen.getByText('+0.00000001 ML')).toBeInTheDocument()
})

test('a confirmed movement shows its worth instead of a status', () => {
  render(
    <TxRow t={{ ...tx, status: 'Confirmed', conf: undefined, usd: 512.3 }} />,
  )
  expect(screen.queryByText('Confirmed')).not.toBeInTheDocument()
  expect(screen.getByText('$512.30')).toBeInTheDocument()
})

test('draws the swap glyph for a swap', () => {
  render(<TxRow t={{ ...tx, kind: 'swap', sym: 'ML', amount: null }} />)
  expect(screen.getByText('Swapped')).toBeInTheDocument()
  expect(screen.getByTestId('icon-swap')).toBeInTheDocument()
  expect(screen.getByText(Portfolio.UNKNOWN_FIGURE)).toBeInTheDocument()
})

test.each([
  ['delegated', 'Delegated ML', '-5 ML', 'icon-stake'],
  ['delegation-created', 'Delegation created', '-5 ML', 'icon-stake'],
  ['pool-created', 'Pool created', '-5 ML', 'icon-stake'],
  ['withdrawn', 'Withdrawn ML', '+5 ML', 'icon-stake'],
  ['order-created', 'Order placed', '-5 ML', 'icon-arrow_up'],
  ['order-concluded', 'Order closed', '+5 ML', 'icon-arrow_dn'],
  ['token-issued', 'Token issued', '-5 ML', 'icon-arrow_up'],
  ['burned', 'Burned ML', '-5 ML', 'icon-arrow_up'],
  ['other', 'Transaction', '-5 ML', 'icon-arrow_up'],
])('titles a %s movement', (kind, title, amount, glyph) => {
  render(
    <TxRow
      t={{
        ...tx,
        kind,
        sym: 'ML',
        amount: 5,
        status: undefined,
        conf: undefined,
      }}
    />,
  )
  expect(screen.getByText(title)).toBeInTheDocument()
  expect(screen.getByText(amount)).toBeInTheDocument()
  expect(screen.getByTestId(glyph)).toBeInTheDocument()
})

test('names a transfer to the wallet itself and signs only what it cost', () => {
  const { rerender } = render(
    <TxRow
      t={{ ...tx, kind: 'self', sym: 'ML', amount: 0.25, status: undefined }}
    />,
  )
  expect(screen.getByText('Sent to yourself')).toBeInTheDocument()
  expect(screen.getByText('-0.25 ML')).toBeInTheDocument()
  expect(screen.getByTestId('icon-arrow_up')).toBeInTheDocument()

  rerender(
    <TxRow
      t={{ ...tx, kind: 'self', sym: 'LAZY', amount: 0, status: undefined }}
    />,
  )
  expect(screen.getByText('0 LAZY')).toBeInTheDocument()
})

test('masks the amount and worth of a hidden movement', () => {
  render(<TxRow t={{ ...tx, hidden: true, status: 'Confirmed', usd: 10 }} />)
  expect(screen.getByText(Portfolio.MASK_AMOUNT)).toBeInTheDocument()
  expect(screen.getByText(Portfolio.MASK_WORTH)).toBeInTheDocument()
})

test('marks a failed movement down', () => {
  render(<TxRow t={{ ...tx, status: 'Failed' }} />)
  expect(screen.getByText('Failed')).toHaveClass('down')
})

test('stands in for an unknown amount and leaves the meta empty', () => {
  render(
    <TxRow
      t={{
        kind: 'sent',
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

test('opens on a press', () => {
  const onClick = jest.fn()
  render(<TxRow t={{ ...tx, onClick }} />)
  fireEvent.click(screen.getByTestId('design-tx-row'))
  expect(onClick).toHaveBeenCalledTimes(1)
})
