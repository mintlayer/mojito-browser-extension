import { fireEvent, render, screen } from '@testing-library/react'

import { badgeOfAsset } from '../../basic/TokenBadge/TokenBadge'
import OrderSheet from './OrderSheet'

const renderSheet = (props = {}) => {
  const handlers = {
    onClose: jest.fn(),
    onCopy: jest.fn(),
    onUse: jest.fn(),
  }
  render(
    <OrderSheet
      pay={{ badge: badgeOfAsset({ symbol: 'ML', type: 'coin' }), name: 'ML' }}
      get={{
        badge: badgeOfAsset({ symbol: 'MUSD', type: 'token' }),
        name: 'MUSD',
      }}
      id="tordr1fzyp…e0aj9"
      rate="0.00001298"
      inverse="1 MUSD = 77,005.86 ML"
      percentLeft={64}
      left="1.6 of 2.5 MUSD left"
      unlisted={false}
      rows={[
        { label: 'Gives', value: '1.6 MUSD' },
        { label: 'Order ID', value: 'tordr1full', mono: true },
      ]}
      raw='{"order_id":"tordr1full"}'
      useLabel="Use this order"
      useDisabled={false}
      {...handlers}
      {...props}
    />,
  )
  return handlers
}

test('shows the pair, the price and how much is filled', () => {
  renderSheet()

  expect(screen.getByRole('dialog', { name: 'Order details' })).toBeVisible()
  const sheet = screen.getByTestId('order-sheet')
  expect(sheet).toHaveTextContent('MUSD for ML')
  expect(sheet).toHaveTextContent('tordr1fzyp…e0aj9')
  expect(sheet).toHaveTextContent('0.00001298 MUSD per ML')
  expect(sheet).toHaveTextContent('1 MUSD = 77,005.86 ML')
  expect(sheet).toHaveTextContent('Filled 36%')
  expect(sheet).toHaveTextContent('1.6 of 2.5 MUSD left')
  expect(screen.getByTestId('fill-bar').firstElementChild).toHaveStyle({
    width: '64%',
  })
  expect(screen.getByTestId('order-sheet-details')).toHaveTextContent(
    'Gives1.6 MUSDOrder IDtordr1full',
  )
  expect(screen.getByText('{"order_id":"tordr1full"}')).toBeInTheDocument()
  expect(screen.getByText('Raw API response')).toBeInTheDocument()
  expect(sheet).not.toHaveTextContent('not in the Mintlayer token list')
})

test('warns about a token outside the list', () => {
  renderSheet({ unlisted: true })

  expect(screen.getByTestId('order-sheet')).toHaveTextContent(
    'This token is not in the Mintlayer token list. Anyone can issue a token — check the token ID with the project before you swap.',
  )
})

test('copies the id and uses the order', () => {
  const { onCopy, onUse } = renderSheet()

  fireEvent.click(screen.getByTestId('order-sheet-copy'))
  fireEvent.click(screen.getByTestId('order-sheet-use'))
  expect(onCopy).toHaveBeenCalledTimes(1)
  expect(onUse).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('order-sheet-copy')).toHaveTextContent('Copy ID')
  expect(screen.getByTestId('order-sheet-use')).toHaveTextContent(
    'Use this order',
  )
})

test('holds back an order too small to use', () => {
  const { onUse } = renderSheet({ useLabel: 'Too small', useDisabled: true })

  const use = screen.getByTestId('order-sheet-use')
  expect(use).toHaveTextContent('Too small')
  expect(use).toBeDisabled()
  fireEvent.click(use)
  expect(onUse).not.toHaveBeenCalled()
})

test('closes on Escape', () => {
  const { onClose } = renderSheet()

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(onClose).toHaveBeenCalled()
})
