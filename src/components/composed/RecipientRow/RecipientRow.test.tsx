import { fireEvent, render, screen } from '@testing-library/react'
import RecipientRow from './RecipientRow'

test('offers an address paid before', () => {
  const onClick = jest.fn()
  render(
    <RecipientRow
      name="Sent 1.1 ML · 4 Apr"
      address="tmt1qaddress"
      onClick={onClick}
    />,
  )

  const row = screen.getByRole('button', {
    name: 'Sent 1.1 ML · 4 Apr, tmt1qaddress',
  })
  expect(row).toHaveAttribute('type', 'button')
  expect(screen.getByTestId('icon-arrow_up')).toBeInTheDocument()
  fireEvent.click(row)
  expect(onClick).toHaveBeenCalledTimes(1)
})
