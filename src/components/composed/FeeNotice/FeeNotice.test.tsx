import { render, screen } from '@testing-library/react'

import FeeNotice from './FeeNotice'

test('states the fee, politely, and keeps quiet with nothing wrong', () => {
  render(
    <FeeNotice
      fee="≈ 0.2 ML"
      notice=""
      feeTestId="fee"
      noticeTestId="notice"
    />,
  )

  expect(screen.getByTestId('fee')).toHaveTextContent('Network fee ≈ 0.2 ML')
  expect(screen.getByTestId('fee')).toHaveAttribute('aria-live', 'polite')
  expect(screen.getByTestId('notice')).toBeEmptyDOMElement()
  expect(screen.getByTestId('notice')).not.toHaveAttribute('role')
  expect(screen.getByTestId('fee')).not.toHaveClass('centered')
})

test('raises what is wrong, centred under an amount', () => {
  render(
    <FeeNotice
      fee="—"
      notice="Insufficient balance"
      feeTestId="fee"
      noticeTestId="notice"
      noticeId="amount-notice"
      centered
    />,
  )

  const notice = screen.getByRole('alert')
  expect(notice).toHaveTextContent('Insufficient balance')
  expect(notice).toHaveAttribute('id', 'amount-notice')
  expect(notice).toHaveClass('centered')
  expect(screen.getByTestId('fee')).toHaveClass('centered')
})
