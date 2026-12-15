import { createRef } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'

import SeedWordField from './SeedWordField'

test('shows its position and passes typing, keys and pastes on', () => {
  const onChange = jest.fn()
  const onKeyDown = jest.fn()
  const onPaste = jest.fn()
  const ref = createRef<HTMLInputElement>()
  render(
    <SeedWordField
      position={3}
      value="ridge"
      inputRef={ref}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
    />,
  )

  const input = screen.getByLabelText('Word 3')
  expect(ref.current).toBe(input)
  expect(input).toHaveValue('ridge')
  expect(screen.getByText('3')).toHaveClass('position')
  expect(input).not.toHaveAttribute('aria-invalid')
  expect(input.closest('label')).not.toHaveClass('invalid')
  expect(input).toHaveAttribute('autocomplete', 'off')
  expect(input).toHaveAttribute('spellcheck', 'false')

  fireEvent.change(input, { target: { value: 'ridges' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  fireEvent.paste(input)

  expect(onChange).toHaveBeenCalledWith('ridges')
  expect(onKeyDown).toHaveBeenCalledTimes(1)
  expect(onPaste).toHaveBeenCalledTimes(1)
})

test('marks a word the check rejected', () => {
  render(
    <SeedWordField
      position={1}
      value="xyzzy"
      invalid
      onChange={jest.fn()}
    />,
  )

  const input = screen.getByLabelText('Word 1')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input.closest('label')).toHaveClass('invalid')
})
