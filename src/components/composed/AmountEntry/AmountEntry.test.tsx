import { fireEvent, render, screen } from '@testing-library/react'
import AmountEntry from './AmountEntry'

const renderEntry = (props = {}) => {
  const handlers = {
    onChange: jest.fn(),
    onMax: jest.fn(),
    onFlip: jest.fn(),
  }
  render(
    <AmountEntry
      value="1.5"
      unit="ML"
      decimals={2}
      testIdPrefix="stake"
      available="10 ML"
      fee="≈ 0.2 ML"
      notice=""
      onChange={handlers.onChange}
      onMax={handlers.onMax}
      {...props}
    />,
  )
  return handlers
}

test('shows the amount, what is available and the fee', () => {
  renderEntry()

  expect(screen.getByTestId('stake-amount')).toHaveValue('1.5')
  expect(screen.getByLabelText('Amount')).toHaveAttribute(
    'inputmode',
    'decimal',
  )
  expect(screen.getByText('ML')).toBeInTheDocument()
  expect(screen.getByText('Available 10 ML')).toBeInTheDocument()
  expect(screen.getByTestId('stake-fee')).toHaveTextContent(
    'Network fee ≈ 0.2 ML',
  )
  expect(screen.getByTestId('stake-amount-error')).toBeEmptyDOMElement()
  expect(screen.getByTestId('stake-amount-error')).not.toHaveAttribute('role')
  expect(screen.queryByTestId('stake-flip')).not.toBeInTheDocument()
})

test('cleans what is typed to the unit’s decimals', () => {
  const { onChange } = renderEntry()

  fireEvent.change(screen.getByTestId('stake-amount'), {
    target: { value: '1,2345abc' },
  })

  expect(onChange).toHaveBeenCalledWith('1.23')
})

test('sizes the field by hand where the browser cannot', () => {
  renderEntry({ value: '12345' })
  expect(screen.getByTestId('stake-amount')).toHaveStyle({ width: '5ch' })
})

test('lets the field size itself where the browser can', () => {
  const supports = jest.fn(() => true)
  const { CSS } = window
  Object.defineProperty(window, 'CSS', {
    value: { supports },
    configurable: true,
  })
  try {
    renderEntry({ value: '' })
    expect(supports).toHaveBeenCalledWith('field-sizing', 'content')
    expect(screen.getByTestId('stake-amount')).not.toHaveAttribute('style')
  } finally {
    Object.defineProperty(window, 'CSS', { value: CSS, configurable: true })
  }
})

test('keeps a one-character field when nothing is typed', () => {
  renderEntry({ value: '' })
  expect(screen.getByTestId('stake-amount')).toHaveStyle({ width: '1ch' })
})

test('fills in the most it can, unless that is not known yet', () => {
  const { onMax } = renderEntry()
  fireEvent.click(screen.getByTestId('stake-max'))
  expect(onMax).toHaveBeenCalledTimes(1)
})

test('holds the most back while it is not known', () => {
  renderEntry({ maxDisabled: true })
  expect(screen.getByTestId('stake-max')).toBeDisabled()
})

test('says what is wrong, on the field itself too', () => {
  renderEntry({ notice: 'Not enough ML for amount + fee' })
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Not enough ML for amount + fee',
  )
  const field = screen.getByLabelText('Amount')
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveAccessibleDescription('Not enough ML for amount + fee')
})

test('leaves a field with nothing wrong undescribed', () => {
  renderEntry({ notice: '' })
  const field = screen.getByLabelText('Amount')
  expect(field).toHaveAttribute('aria-invalid', 'false')
  expect(field).not.toHaveAttribute('aria-describedby')
})

test('reads out a fee as it changes', () => {
  renderEntry({ fee: 'calculating…' })
  expect(screen.getByTestId('stake-fee')).toHaveAttribute('aria-live', 'polite')
})

test('offers to switch the unit when there is one to switch to', () => {
  renderEntry({
    equivalent: '≈ $3.00',
    flipTo: 'USD',
    onFlip: jest.fn(),
  })

  const flip = screen.getByTestId('stake-flip')
  expect(flip).toHaveAccessibleName('≈ $3.00. Switch to USD')
  expect(screen.getByTestId('icon-swap_vertical')).toBeInTheDocument()
})

test('calls back when the unit is switched', () => {
  const onFlip = jest.fn()
  renderEntry({ equivalent: '≈ $3.00', flipTo: 'USD', onFlip })

  fireEvent.click(screen.getByTestId('stake-flip'))
  expect(onFlip).toHaveBeenCalledTimes(1)
})

test('offers no switch without a figure to show', () => {
  renderEntry({ equivalent: null, onFlip: jest.fn() })
  expect(screen.queryByTestId('stake-flip')).not.toBeInTheDocument()
})

test('places extra controls before the fee', () => {
  renderEntry({ children: <div data-testid="tiers" /> })

  const tiers = screen.getByTestId('tiers')
  expect(
    tiers.compareDocumentPosition(screen.getByTestId('stake-fee')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})
