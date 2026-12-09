import { fireEvent, render, screen } from '@testing-library/react'

import OrderCard from './OrderCard'

const renderCard = (props = {}) => {
  const onSelect = jest.fn()
  const onInfo = jest.fn()
  render(
    <OrderCard
      rate="0.00001298"
      pay="ML"
      get="MUSD"
      best={false}
      unlisted={false}
      available="2.56"
      percent={64}
      takes="197,209"
      id="tordr1xhw…fnph"
      selected={false}
      onSelect={onSelect}
      onInfo={onInfo}
      {...props}
    />,
  )
  return { onSelect, onInfo, card: screen.getByTestId('order-card') }
}

test('shows the rate, what is left and what it takes', () => {
  const { card } = renderCard()

  expect(card).toHaveTextContent('0.00001298 MUSD per ML')
  expect(card).toHaveTextContent('2.56 MUSD available')
  expect(card).toHaveTextContent('64% left')
  expect(card).toHaveTextContent('Takes up to 197,209 ML')
  expect(card).toHaveTextContent('tordr1xhw…fnph')
  expect(card).not.toHaveTextContent('Best')
  expect(card).not.toHaveTextContent('Unlisted')
  expect(screen.getByTestId('fill-bar').firstElementChild).toHaveStyle({
    width: '64%',
  })
})

test('marks the best and the unlisted', () => {
  const { card } = renderCard({ best: true, unlisted: true })

  expect(card).toHaveTextContent('per MLBestUnlisted')
})

test('reads as a toggle that is on when chosen', () => {
  const { card } = renderCard({ selected: true })

  expect(card).toHaveAttribute('role', 'button')
  expect(card).toHaveAttribute('tabindex', '0')
  expect(card).toHaveAttribute('aria-pressed', 'true')
  expect(card).toHaveClass('card', 'selected')
  expect(card).not.toHaveClass('tooSmall')
})

test('reads as off when another order is chosen', () => {
  const { card } = renderCard()

  expect(card).toHaveAttribute('aria-pressed', 'false')
  expect(card).not.toHaveClass('selected')
})

test('is chosen by a click, Enter or Space', () => {
  const { card, onSelect } = renderCard()

  fireEvent.click(card)
  expect(fireEvent.keyDown(card, { key: 'Enter' })).toBe(false)
  expect(fireEvent.keyDown(card, { key: ' ' })).toBe(false)
  expect(onSelect).toHaveBeenCalledTimes(3)
})

test('ignores other keys', () => {
  const { card, onSelect } = renderCard()

  expect(fireEvent.keyDown(card, { key: 'Tab' })).toBe(true)
  expect(onSelect).not.toHaveBeenCalled()
})

test('opens the details without choosing the order', () => {
  const { onSelect, onInfo } = renderCard()

  fireEvent.click(screen.getByRole('button', { name: 'Order details' }))
  expect(onInfo).toHaveBeenCalledTimes(1)
  expect(onSelect).not.toHaveBeenCalled()
})

test('leaves the keys of the details button to the button', () => {
  const { onSelect } = renderCard()
  const info = screen.getByTestId('order-card-info')

  expect(fireEvent.keyDown(info, { key: 'Enter' })).toBe(true)
  expect(fireEvent.keyDown(info, { key: ' ' })).toBe(true)
  expect(onSelect).not.toHaveBeenCalled()
})

test('says when it is too small for the amount', () => {
  const { card } = renderCard({
    tooSmall: 'Too small for 5 ML · max 1',
  })

  expect(card).toHaveClass('tooSmall')
  expect(card).toHaveTextContent('Too small for 5 ML · max 1')
  expect(card).not.toHaveTextContent('Takes up to')
  expect(card).not.toHaveTextContent('tordr1xhw…fnph')
})
