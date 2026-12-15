import { render, screen, fireEvent } from '@testing-library/react'

import TextLink from './TextLink'

test('is a plain button that reports clicks', () => {
  const onClick = jest.fn()
  render(
    <TextLink
      label="Forgot password?"
      onClick={onClick}
    />,
  )

  const link = screen.getByTestId('text-link')
  expect(link).toHaveAttribute('type', 'button')
  expect(link).toHaveTextContent('Forgot password?')

  fireEvent.click(link)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('takes its own test id', () => {
  render(
    <TextLink
      label="Back"
      onClick={jest.fn()}
      dataTestId="back-link"
    />,
  )

  expect(screen.getByTestId('back-link')).toBeInTheDocument()
})
