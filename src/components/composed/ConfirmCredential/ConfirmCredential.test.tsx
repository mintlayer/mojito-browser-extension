import { fireEvent, render, screen } from '@testing-library/react'

import ConfirmCredential, { confirmTitle } from './ConfirmCredential'

const renderCredential = (
  props: Partial<Parameters<typeof ConfirmCredential>[0]> = {},
) => {
  const onPasswordChange = jest.fn()
  const onUsePassword = jest.fn()
  render(
    <ConfirmCredential
      passkey={false}
      password=""
      onPasswordChange={onPasswordChange}
      onUsePassword={onUsePassword}
      {...props}
    />,
  )
  return { onPasswordChange, onUsePassword }
}

test('names the sheet after the way the user confirms', () => {
  expect(confirmTitle(true)).toBe('Confirm with this device')
  expect(confirmTitle(false)).toBe('Confirm with your password')
})

test('asks for the device instead of a password in passkey mode', () => {
  const { onUsePassword } = renderCredential({ passkey: true })

  expect(screen.getByTestId('passkey-hint')).toHaveTextContent(
    'Use biometrics or your screen lock.',
  )
  expect(screen.getByTestId('icon-fingerprint')).toHaveAttribute(
    'stroke',
    'var(--mo-accent)',
  )
  expect(screen.queryByTestId('input')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('use-password'))
  expect(onUsePassword).toHaveBeenCalledTimes(1)
})

test('takes a focused password field otherwise', () => {
  const { onPasswordChange } = renderCredential({ password: 'abc' })
  const input = screen.getByTestId('input')

  expect(input).toHaveValue('abc')
  expect(input).toHaveAttribute('type', 'password')
  expect(input).toHaveAttribute('placeholder', 'Enter your password')
  expect(input).toHaveFocus()
  expect(screen.queryByTestId('passkey-hint')).not.toBeInTheDocument()
  expect(screen.queryByTestId('use-password')).not.toBeInTheDocument()

  fireEvent.change(input, { target: { value: 'abcd' } })
  expect(onPasswordChange).toHaveBeenCalledWith('abcd')
})

test.each([
  [{ invalid: true }, true],
  [{}, false],
])(
  'marks the password field invalid only when told to: %p',
  (props, marked) => {
    renderCredential(props)
    expect(/invalid/.test(screen.getByTestId('input').className)).toBe(marked)
  },
)
