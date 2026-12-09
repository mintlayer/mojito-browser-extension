import { fireEvent, render, screen } from '@testing-library/react'
import MiniAction from './MiniAction'

test('a press runs its action', () => {
  const onClick = jest.fn()
  render(
    <MiniAction
      icon="copy"
      label="Copy TX ID"
      stroke={1.8}
      onClick={onClick}
      dataTestId="copy"
    />,
  )
  const action = screen.getByRole('button', { name: 'Copy TX ID' })
  expect(action).toHaveAttribute('type', 'button')
  expect(screen.getByTestId('icon-copy')).toHaveAttribute('stroke-width', '1.8')

  fireEvent.click(action)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('a link opens elsewhere', () => {
  render(
    <MiniAction
      icon="arrow_up_right"
      label="Explorer"
      stroke={2}
      href="https://explorer.mintlayer.org/tx/abc"
      dataTestId="explorer"
    />,
  )
  const link = screen.getByRole('link', { name: 'Explorer' })
  expect(link).toHaveAttribute('href', 'https://explorer.mintlayer.org/tx/abc')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noreferrer')
  expect(screen.getByTestId('explorer')).toBe(link)
})
