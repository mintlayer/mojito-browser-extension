import { fireEvent, render, screen } from '@testing-library/react'
import LockedEntry from './LockedEntry'

test('leads to the locked coins and says what they are', () => {
  const onClick = jest.fn()
  render(
    <LockedEntry
      title="53.319 ML locked"
      caption="3 locks · next unlock in ~24 h"
      onClick={onClick}
    />,
  )
  const entry = screen.getByRole('button', {
    name: '53.319 ML locked, 3 locks · next unlock in ~24 h',
  })
  expect(entry).toHaveAttribute('type', 'button')
  expect(screen.getByTestId('lock-badge')).toBeInTheDocument()
  expect(screen.getByTestId('icon-chevron_r')).toBeInTheDocument()

  fireEvent.click(entry)
  expect(onClick).toHaveBeenCalledTimes(1)
})
