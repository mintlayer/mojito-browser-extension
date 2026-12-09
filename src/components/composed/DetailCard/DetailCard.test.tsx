import { render, screen, within } from '@testing-library/react'
import DetailCard from './DetailCard'

test('lists label and value rows, the mono ones set apart', () => {
  render(
    <DetailCard
      rows={[
        { label: 'Price', value: '$2.62' },
        { label: 'Token ID', value: <b>tmltk1…</b>, mono: true },
      ]}
    />,
  )
  const card = screen.getByTestId('detail-card')
  const terms = within(card).getAllByRole('term')
  const values = within(card).getAllByRole('definition')

  expect(terms.map((term) => term.textContent)).toEqual(['Price', 'Token ID'])
  expect(values[0]).toHaveTextContent('$2.62')
  expect(values[0]).toHaveClass('value')
  expect(values[1]).toHaveClass('valueMono')
  expect(within(values[1]).getByText('tmltk1…').tagName).toBe('B')
})

test('takes its own test id', () => {
  render(
    <DetailCard
      rows={[]}
      dataTestId="review"
    />,
  )
  expect(screen.getByTestId('review')).toBeEmptyDOMElement()
})

test('sets the total row apart and qualifies a value with a caption', () => {
  render(
    <DetailCard
      rows={[
        { label: 'Amount', value: '1 BTC', caption: '≈ $60,000.00' },
        { label: 'Total', value: '1.0001 BTC', emphasis: true },
      ]}
    />,
  )

  expect(screen.getByText('≈ $60,000.00')).toHaveClass('caption')
  expect(screen.getByText('Total').parentElement).toHaveClass('emphasis')
  expect(screen.getByText('Amount').parentElement).not.toHaveClass('emphasis')
})

test('sets an earned figure in the accent', () => {
  render(
    <DetailCard
      rows={[{ label: 'Rewards earned', value: '+1 ML', accent: true }]}
    />,
  )
  expect(screen.getByText('+1 ML')).toHaveClass('accent')
})

test('keeps rows that share a label apart', () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <DetailCard
      rows={[
        { label: 'Amount', value: '1 ML' },
        { label: 'Amount', value: '5 LAZY' },
      ]}
    />,
  )

  expect(screen.getByText('1 ML')).toBeInTheDocument()
  expect(screen.getByText('5 LAZY')).toBeInTheDocument()
  expect(error).not.toHaveBeenCalled()
  error.mockRestore()
})
