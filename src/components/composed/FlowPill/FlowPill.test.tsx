import { render, screen } from '@testing-library/react'
import FlowPill from './FlowPill'

test('names where the flow goes', () => {
  render(<FlowPill label="To">tmt1q8k…u0cf</FlowPill>)

  expect(screen.getByTestId('flow-pill')).toHaveTextContent('Totmt1q8k…u0cf')
  expect(screen.getByText('To')).toBeInTheDocument()
})

test('shows a leading mark and no label', () => {
  render(
    <FlowPill
      leading={<span data-testid="avatar" />}
      dataTestId="stake-target"
    >
      tpool1abc…wxyz
    </FlowPill>,
  )

  const pill = screen.getByTestId('stake-target')
  expect(pill.firstChild).toBe(screen.getByTestId('avatar'))
  expect(pill).toHaveTextContent('tpool1abc…wxyz')
  expect(pill.children).toHaveLength(2)
})
