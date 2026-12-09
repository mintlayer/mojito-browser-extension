import { fireEvent, render, screen } from '@testing-library/react'

import { badgeOfAsset } from '../../basic/TokenBadge/TokenBadge'
import SwapBox from './SwapBox'

const ML = {
  badge: badgeOfAsset({ symbol: 'ML', type: 'coin' }),
  name: 'ML',
  unlisted: false,
}

const renderPay = (props = {}) => {
  const onChange = jest.fn()
  const onMax = jest.fn()
  const onPickToken = jest.fn()
  render(
    <SwapBox
      label="You pay"
      note="Balance 159.67 ML"
      onMax={onMax}
      value="1.5"
      onChange={onChange}
      token={ML}
      onPickToken={onPickToken}
      testIdPrefix="swap-pay"
      {...props}
    />,
  )
  return { onChange, onMax, onPickToken }
}

test('takes the amount to pay', () => {
  const { onChange } = renderPay()

  const input = screen.getByTestId('swap-pay-amount')
  expect(input).toHaveValue('1.5')
  expect(input).toHaveAttribute('inputmode', 'decimal')
  expect(input).toHaveAccessibleName('You pay')

  fireEvent.change(input, { target: { value: '2' } })
  expect(onChange).toHaveBeenCalledWith('2')
})

test('marks the box that takes input', () => {
  renderPay()

  expect(screen.getByTestId('swap-pay-box')).toHaveClass('box', 'pay')
})

test('shows the note and fills the most it can', () => {
  const { onMax } = renderPay()

  expect(screen.getByTestId('swap-pay-note')).toHaveTextContent(
    'Balance 159.67 ML',
  )
  fireEvent.click(screen.getByTestId('swap-pay-max'))
  expect(onMax).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('swap-pay-max')).toBeEnabled()
})

test('can hold Max back', () => {
  renderPay({ maxDisabled: true })

  expect(screen.getByTestId('swap-pay-max')).toBeDisabled()
})

test('leaves Max out when there is nothing to fill', () => {
  renderPay({ onMax: undefined, note: undefined })

  expect(screen.queryByTestId('swap-pay-max')).not.toBeInTheDocument()
  expect(screen.getByTestId('swap-pay-note')).toBeEmptyDOMElement()
})

test('opens the token picker', () => {
  const { onPickToken } = renderPay()

  fireEvent.click(screen.getByTestId('swap-pay-token'))
  expect(onPickToken).toHaveBeenCalledTimes(1)
})

test.each([
  ['12345678', ''],
  ['123456789', 'smallish'],
  ['12345678901', 'smallish'],
  ['123456789012', 'smaller'],
])('sizes %s to fit', (value, size) => {
  renderPay({ value })

  const input = screen.getByTestId('swap-pay-amount')
  expect(input.className.trim().split(/\s+/)).toEqual(
    size ? ['amount', size] : ['amount'],
  )
})

test('shows what comes back without taking input', () => {
  render(
    <SwapBox
      label="You receive"
      value="0.000019"
      token={ML}
      onPickToken={() => {}}
      testIdPrefix="swap-get"
    />,
  )

  const output = screen.getByTestId('swap-get-amount')
  expect(output.tagName).toBe('OUTPUT')
  expect(output).toHaveTextContent('0.000019')
  expect(output).toHaveAccessibleName('You receive')
  expect(output).not.toHaveClass('zero')
  expect(screen.getByTestId('swap-get-box')).not.toHaveClass('pay')
  expect(screen.queryByTestId('swap-get-max')).not.toBeInTheDocument()
})

test('greys out a zero return', () => {
  render(
    <SwapBox
      label="You receive"
      value="0"
      token={ML}
      onPickToken={() => {}}
      testIdPrefix="swap-get"
    />,
  )

  expect(screen.getByTestId('swap-get-amount')).toHaveClass('output', 'zero')
})
