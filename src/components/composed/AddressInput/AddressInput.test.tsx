import { act, fireEvent, render, screen } from '@testing-library/react'
import AddressInput from './AddressInput'

const renderInput = (props = {}) => {
  const onChange = jest.fn()
  render(
    <AddressInput
      id="delegation-pool"
      label="Pool ID"
      value="tpool1"
      onChange={onChange}
      placeholder="Paste the pool ID"
      message={null}
      pasteTestId="delegation-paste"
      errorTestId="delegation-pool-error"
      {...props}
    />,
  )
  return onChange
}

beforeEach(() => {
  Object.assign(navigator, {
    clipboard: { readText: jest.fn().mockResolvedValue('  tpool1pasted  ') },
  })
})

test('labels the field and passes on what is typed', () => {
  const onChange = renderInput()

  const field = screen.getByLabelText('Pool ID')
  expect(field).toBe(screen.getByTestId('delegation-pool'))
  expect(field).toHaveValue('tpool1')
  expect(field).toHaveAttribute('placeholder', 'Paste the pool ID')
  expect(field).toHaveAttribute('spellcheck', 'false')
  expect(field).not.toHaveClass('invalid')
  expect(field).toHaveAttribute('aria-invalid', 'false')
  expect(field).not.toHaveAttribute('aria-describedby')

  fireEvent.change(field, { target: { value: 'tpool1typed' } })
  expect(onChange).toHaveBeenCalledWith('tpool1typed')
  expect(screen.getByTestId('delegation-pool-error')).toBeEmptyDOMElement()
  expect(screen.getByTestId('delegation-pool-error')).not.toHaveAttribute(
    'role',
  )
})

test('marks the field and says what is wrong', () => {
  renderInput({ message: 'This doesn’t look like a pool ID' })

  const field = screen.getByTestId('delegation-pool')
  expect(field).toHaveClass('invalid')
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveAccessibleDescription('This doesn’t look like a pool ID')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'This doesn’t look like a pool ID',
  )
})

test('pastes from the clipboard, trimmed', async () => {
  const onChange = renderInput()

  await act(async () => {
    fireEvent.click(screen.getByTestId('delegation-paste'))
  })

  expect(onChange).toHaveBeenCalledWith('tpool1pasted')
})

test('ignores a clipboard it cannot read', async () => {
  ;(navigator.clipboard.readText as jest.Mock).mockRejectedValueOnce(
    new Error('denied'),
  )
  const onChange = renderInput()

  await act(async () => {
    fireEvent.click(screen.getByTestId('delegation-paste'))
  })

  expect(onChange).not.toHaveBeenCalled()
})
