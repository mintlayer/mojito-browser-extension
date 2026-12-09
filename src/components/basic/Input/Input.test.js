import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Expressions } from '@Constants'
import Input from './Input.tsx'

test('Input component', () => {
  render(<Input />)
  const inputComponent = screen.getByTestId('input')

  inputComponent.focus()
  inputComponent.blur()
  fireEvent.change(inputComponent, { target: { value: 'test' } })

  expect(inputComponent).toBeInTheDocument()
  expect(inputComponent).toHaveClass('input')
  expect(inputComponent).toHaveAttribute('placeholder', 'Placeholder')
})

test('Input component with placeholder', () => {
  render(<Input placeholder="inputfield" />)
  const inputComponent = screen.getByTestId('input')

  expect(inputComponent).toBeInTheDocument()
  expect(inputComponent).toHaveAttribute('placeholder', 'inputfield')
})

test('Input component with pattern', () => {
  const passwordPattern = Expressions.PASSWORD
  render(<Input pattern={passwordPattern} />)
  const inputComponent = screen.getByTestId('input')

  expect(inputComponent).toBeInTheDocument()
  expect(inputComponent).toHaveAttribute('pattern', passwordPattern.toString())
})

test('Input component with extra classes', () => {
  render(<Input extraStyleClasses={['testClass', 'otherTestClass']} />)
  const inputComponent = screen.getByTestId('input')

  expect(inputComponent).toBeInTheDocument()
  expect(inputComponent).toHaveClass('input')
  expect(inputComponent).toHaveClass('testClass')
  expect(inputComponent).toHaveClass('otherTestClass')
})

test('Input component with blur, focus, and change function', () => {
  let val
  const mockHandleBlurFn = jest.fn()
  const mockHandleFocusFn = jest.fn()
  const mockHandleChangeFn = jest.fn((ev) => {
    val = ev.target.value
  })

  render(
    <Input
      onBlurHandle={mockHandleBlurFn}
      onFocusHandle={mockHandleFocusFn}
      onChangeHandle={mockHandleChangeFn}
    />,
  )
  const inputComponent = screen.getByTestId('input')

  inputComponent.focus()
  fireEvent.change(inputComponent, { target: { value: 'test' } })
  inputComponent.blur()

  expect(inputComponent).toBeInTheDocument()
  expect(mockHandleBlurFn).toHaveBeenCalledTimes(1)
  expect(mockHandleFocusFn).toHaveBeenCalledTimes(1)
  expect(mockHandleChangeFn).toHaveBeenCalledTimes(1)
  expect(val).toBe('test')

  inputComponent.focus()
  fireEvent.change(inputComponent, { target: { value: 'test2' } })
  inputComponent.blur()

  expect(mockHandleBlurFn).toHaveBeenCalledTimes(2)
  expect(mockHandleFocusFn).toHaveBeenCalledTimes(2)
  expect(mockHandleChangeFn).toHaveBeenCalledTimes(2)
  expect(val).toBe('test2')
})

test('Input component with validity', async () => {
  const { rerender } = render(<Input />)
  let inputComponent = screen.getByTestId('input')

  expect(inputComponent).not.toHaveClass('valid')
  expect(inputComponent).not.toHaveClass('invalid')

  rerender(<Input validity="invalid" />)
  inputComponent = screen.getByTestId('input')
  await waitFor(() => {
    expect(inputComponent).toHaveClass('invalid')
  })
  expect(inputComponent).not.toHaveClass('valid')

  rerender(<Input validity="valid" />)
  inputComponent = screen.getByTestId('input')
  await waitFor(() => {
    expect(inputComponent).toHaveClass('valid')
  })
  expect(inputComponent).not.toHaveClass('invalid')

  rerender(<Input validity="anythingElse" />)
  inputComponent = screen.getByTestId('input')
  await waitFor(() => {
    expect(inputComponent).not.toHaveClass('anythingElse')
  })

  expect(inputComponent).not.toHaveClass('valid')
  expect(inputComponent).not.toHaveClass('invalid')
})

test('Input component - password', async () => {
  const { rerender } = render(<Input />)
  let inputComponent = screen.getByTestId('input')

  expect(inputComponent).toHaveAttribute('type', 'text')

  rerender(<Input password />)
  inputComponent = screen.getByTestId('input')
  await waitFor(() => {
    expect(inputComponent).toHaveAttribute('type', 'password')
  })
})

test('Input component - id', async () => {
  render(<Input id="testId" />)
  const inputComponent = screen.getByTestId('input')

  expect(inputComponent).toHaveAttribute('id', 'testId')
})

test('Input component - password reveal follows the mobile eye', () => {
  render(
    <Input
      password
      value="secret"
    />,
  )
  const input = screen.getByTestId('input')
  const toggle = screen.getByTestId('toggle-password')

  expect(toggle).toHaveAttribute('type', 'button')
  expect(toggle).toHaveAccessibleName('Show password')
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(input).toHaveAttribute('type', 'password')
  expect(screen.getByTestId('icon-eye')).toBeInTheDocument()

  fireEvent.click(toggle)
  expect(input).toHaveAttribute('type', 'text')
  expect(toggle).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByTestId('icon-eye_off')).toBeInTheDocument()

  fireEvent.click(toggle)
  expect(input).toHaveAttribute('type', 'password')
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByTestId('icon-eye')).toBeInTheDocument()
})

test('Input component - password keeps its spaces, text is trimmed', () => {
  const onChange = jest.fn()
  const { rerender } = render(
    <Input
      password
      onChangeHandle={onChange}
    />,
  )
  fireEvent.change(screen.getByTestId('input'), { target: { value: ' a b ' } })
  expect(screen.getByTestId('input')).toHaveValue(' a b ')

  rerender(<Input onChangeHandle={onChange} />)
  fireEvent.change(screen.getByTestId('input'), { target: { value: ' c d ' } })
  expect(screen.getByTestId('input')).toHaveValue('c d')
  expect(onChange).toHaveBeenCalledTimes(2)
})

test('Input component - numbers only refuses anything else', () => {
  const onChange = jest.fn()
  render(
    <Input
      justNumbers
      onChangeHandle={onChange}
    />,
  )
  const input = screen.getByTestId('input')

  fireEvent.change(input, { target: { value: '1a' } })
  expect(onChange).not.toHaveBeenCalled()
  expect(input).toHaveValue('')

  fireEvent.change(input, { target: { value: '1,2.3' } })
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(input).toHaveValue('1,2.3')
})

test('Input component - mask runs the formatter or clears a mismatch', () => {
  const getMaskedValue = jest.fn((ev) => `[${ev.target.matchedValue[0]}]`)
  render(
    <Input
      mask={/^\d+/}
      getMaskedValue={getMaskedValue}
    />,
  )
  const input = screen.getByTestId('input')

  fireEvent.change(input, { target: { value: '12x' } })
  expect(input).toHaveValue('[12]')

  fireEvent.change(input, { target: { value: 'x' } })
  expect(input).toHaveValue('')
  expect(getMaskedValue).toHaveBeenCalledTimes(1)
})

test('Input component - focus, disabled and value sync', () => {
  const { rerender } = render(
    <Input
      focus
      value="one"
    />,
  )
  const input = screen.getByTestId('input')
  expect(input).toHaveFocus()
  expect(input).toHaveAttribute('autocomplete', 'off')

  rerender(
    <Input
      disabled
      value="two"
    />,
  )
  expect(screen.getByTestId('input')).toHaveValue('two')
  expect(screen.getByTestId('input')).toBeDisabled()
})
