import { render, screen } from '@testing-library/react'
import TrustBadgeRow from './TrustBadgeRow'

test('lists the trust badges in order', () => {
  render(<TrustBadgeRow />)
  const row = screen.getByTestId('trust-badge-row')
  expect(row).toHaveTextContent('Non-custodialAuditedOpen source')
})
