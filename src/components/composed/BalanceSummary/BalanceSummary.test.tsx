import { render, screen } from '@testing-library/react'
import BalanceSummary from './BalanceSummary'

test('splits the total and reads the day as the mobile chip does', () => {
  render(
    <BalanceSummary
      total={5.82}
      change={{ percent: -3.57, value: -0.22 }}
      hidden={false}
    />,
  )
  expect(screen.getByTestId('balance-amount')).toHaveTextContent('$5.82')
  expect(screen.getByText('.82')).toBeInTheDocument()
  expect(screen.getByTestId('balance-change')).toHaveTextContent(
    '-3.57% · $-0.22',
  )
  expect(screen.getByTestId('balance-change')).toHaveClass('down')
})

test('masks the figures when hidden and drops the chip without a change', () => {
  render(
    <BalanceSummary
      total={5.82}
      change={null}
      hidden
    />,
  )
  expect(screen.getByTestId('balance-amount')).toHaveTextContent('••••••')
  expect(screen.queryByTestId('balance-change')).not.toBeInTheDocument()
})
