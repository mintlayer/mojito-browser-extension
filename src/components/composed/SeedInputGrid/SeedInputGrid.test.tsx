import { render, screen, fireEvent } from '@testing-library/react'

import SeedInputGrid from './SeedInputGrid'

test('renders one field per word and reports changes by position', () => {
  const onChangeWord = jest.fn()
  render(
    <SeedInputGrid
      words={['ridge', '', 'acid']}
      onChangeWord={onChangeWord}
    />,
  )

  const fields = screen.getAllByTestId('seed-word-input')
  expect(fields.map((field) => (field as HTMLInputElement).value)).toEqual([
    'ridge',
    '',
    'acid',
  ])
  fields.forEach((field) => expect(field).not.toHaveAttribute('aria-invalid'))

  fireEvent.change(fields[1], { target: { value: 'wolf' } })
  expect(onChangeWord).toHaveBeenCalledWith(1, 'wolf')
})

test('marks the positions the check rejected', () => {
  render(
    <SeedInputGrid
      words={['a', 'b', 'c']}
      invalid={[0, 2]}
      onChangeWord={jest.fn()}
    />,
  )

  const fields = screen.getAllByTestId('seed-word-input')
  expect(fields[0]).toHaveAttribute('aria-invalid', 'true')
  expect(fields[1]).not.toHaveAttribute('aria-invalid')
  expect(fields[2]).toHaveAttribute('aria-invalid', 'true')
})

test('moves on with Enter and lets other keys through', () => {
  render(
    <SeedInputGrid
      words={['', '']}
      onChangeWord={jest.fn()}
    />,
  )
  const [first, second] = screen.getAllByTestId('seed-word-input')

  first.focus()
  const other = new KeyboardEvent('keydown', {
    key: 'a',
    bubbles: true,
    cancelable: true,
  })
  first.dispatchEvent(other)
  expect(other.defaultPrevented).toBe(false)
  expect(first).toHaveFocus()

  const enter = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  })
  first.dispatchEvent(enter)
  expect(enter.defaultPrevented).toBe(true)
  expect(second).toHaveFocus()

  fireEvent.keyDown(second, { key: 'Enter' })
  expect(second).not.toHaveFocus()
})
