import { render, screen } from '@testing-library/react'

import SecurityNote from './SecurityNote'

test('marks a warning with an accent shield', () => {
  render(<SecurityNote text="Never share your phrase." />)

  expect(screen.getByTestId('security-note')).toHaveTextContent(
    'Never share your phrase.',
  )
  const shield = screen.getByTestId('icon-shield')
  expect(shield).toHaveAttribute('stroke', 'var(--mo-accent)')
  expect(shield).toHaveAttribute('width', '15')
  expect(shield).toHaveAttribute('stroke-width', '1.7')
})

test('marks a plain note with an info icon', () => {
  render(
    <SecurityNote
      text="You will need your password."
      icon="info"
    />,
  )

  expect(screen.getByTestId('icon-info')).toBeInTheDocument()
  expect(screen.queryByTestId('icon-shield')).not.toBeInTheDocument()
})
