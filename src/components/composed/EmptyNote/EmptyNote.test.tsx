import { render, screen } from '@testing-library/react'

import EmptyNote from './EmptyNote'

test('shows the title, the text and an action', () => {
  render(
    <EmptyNote
      title="No open orders"
      text="Try the reverse direction."
      dataTestId="swap-no-orders"
    >
      <button type="button">Flip</button>
    </EmptyNote>,
  )

  const note = screen.getByTestId('swap-no-orders')
  expect(note).toHaveTextContent('No open orders')
  expect(note).toHaveTextContent('Try the reverse direction.')
  expect(screen.getByRole('button', { name: 'Flip' })).toBeInTheDocument()
})

test('has a default test id', () => {
  render(
    <EmptyNote
      title="Nothing here"
      text="Yet."
    />,
  )

  expect(screen.getByTestId('empty-note')).toHaveTextContent('Nothing here')
})
