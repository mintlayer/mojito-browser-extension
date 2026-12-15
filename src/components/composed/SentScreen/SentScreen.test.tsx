import { fireEvent, render, screen } from '@testing-library/react'
import SentScreen from './SentScreen'

const TXID = 'a6a3d270fa33eb7fca6f6d2f56c0c3c431f9cad51b2a7881208b5e8f4ec12dcf'

test('says where the money went and leads back or to the transaction', () => {
  const onBack = jest.fn()
  const onView = jest.fn()
  render(
    <SentScreen
      txid={TXID}
      amount="1.5"
      symbol="ML"
      address="tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf"
      onBack={onBack}
      onView={onView}
    />,
  )

  expect(screen.getByRole('heading', { name: 'Sent' })).toBeInTheDocument()
  expect(
    screen.getByText('1.5 ML is on its way to tmt1q8k…u0cf.'),
  ).toBeInTheDocument()
  expect(screen.getByTestId('sent-txid')).toHaveTextContent('TX a6a3d2…c12dcf')
  expect(screen.getByTestId('sent-txid')).toHaveAttribute(
    'aria-label',
    `Transaction ${TXID}`,
  )

  fireEvent.click(screen.getByTestId('sent-back'))
  fireEvent.click(screen.getByTestId('sent-view'))
  expect(onBack).toHaveBeenCalledTimes(1)
  expect(onView).toHaveBeenCalledTimes(1)
})

test('speaks generally without the payment, and keeps a short id whole', () => {
  render(
    <SentScreen
      txid="abc123"
      onBack={jest.fn()}
    />,
  )

  expect(
    screen.getByText('Your transaction is on its way to the network.'),
  ).toBeInTheDocument()
  expect(screen.getByTestId('sent-txid')).toHaveTextContent('TX abc123')
  expect(screen.queryByTestId('sent-view')).not.toBeInTheDocument()
})

test('shortens an id just past the length it keeps whole', () => {
  render(
    <SentScreen
      txid="1234567890abcd"
      onBack={jest.fn()}
    />,
  )
  expect(screen.getByTestId('sent-txid')).toHaveTextContent('TX 123456…90abcd')
})

test('keeps an id of thirteen characters whole', () => {
  render(
    <SentScreen
      txid="1234567890abc"
      onBack={jest.fn()}
    />,
  )
  expect(screen.getByTestId('sent-txid')).toHaveTextContent('TX 1234567890abc')
})
