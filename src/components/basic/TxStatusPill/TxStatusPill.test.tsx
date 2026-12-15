import { render, screen } from '@testing-library/react'
import TxStatusPill from './TxStatusPill'

test('a confirmed transaction gets a tick in the accent', () => {
  render(<TxStatusPill status="confirmed" />)
  const pill = screen.getByRole('status')
  expect(pill).toHaveTextContent('Confirmed')
  expect(pill).toHaveClass('confirmed')
  expect(screen.getByTestId('icon-check')).toBeInTheDocument()
  expect(screen.queryByTestId('tx-status-spinner')).not.toBeInTheDocument()
})

test('a pending transaction spins in amber', () => {
  render(<TxStatusPill status="pending" />)
  const pill = screen.getByRole('status')
  expect(pill).toHaveTextContent('Pending')
  expect(pill).toHaveClass('pending')
  expect(screen.getByTestId('tx-status-spinner')).toBeInTheDocument()
  expect(screen.queryByTestId('icon-check')).not.toBeInTheDocument()
})
