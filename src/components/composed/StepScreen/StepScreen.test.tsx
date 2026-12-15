import { render, screen, fireEvent, within } from '@testing-library/react'

import StepScreen from './StepScreen'

test('lays out the step bar, title, body and action', () => {
  const onSubmit = jest.fn()
  render(
    <StepScreen
      total={4}
      current={2}
      title="Confirm your phrase"
      subtitle="Tap the missing words."
      actionLabel="Continue"
      onSubmit={onSubmit}
      beforeAction={<p>note</p>}
      afterAction={<p>link</p>}
    >
      <p>body</p>
    </StepScreen>,
  )

  const form = screen.getByTestId('step-screen')
  expect(form.tagName).toBe('FORM')
  expect(form).toHaveAttribute('novalidate')
  expect(screen.getByLabelText('Step 2 of 4')).toHaveAttribute(
    'aria-valuenow',
    '2',
  )
  expect(
    screen.getByRole('heading', { level: 1, name: 'Confirm your phrase' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Tap the missing words.')).toHaveClass('subtitle')
  expect(screen.getByText('body')).toBeInTheDocument()

  const action = screen.getByTestId('step-continue')
  expect(action).toHaveAttribute('type', 'submit')
  expect(action).toHaveTextContent('Continue')
  expect(action).toBeEnabled()
  const footer = action.parentElement as HTMLElement
  expect(footer.firstChild).toHaveTextContent('note')
  expect(footer.lastChild).toHaveTextContent('link')

  fireEvent.click(action)
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('does not submit while the action is disabled, even on Enter', () => {
  const onSubmit = jest.fn()
  render(
    <StepScreen
      total={3}
      current={1}
      title="Set a password"
      actionLabel="Continue"
      actionDisabled
      actionTestId="go"
      onSubmit={onSubmit}
      dataTestId="password"
    />,
  )

  expect(screen.getByTestId('go')).toBeDisabled()
  expect(screen.getByTestId('password').querySelector('.subtitle')).toBeNull()
  fireEvent.submit(screen.getByTestId('password'))
  expect(onSubmit).not.toHaveBeenCalled()
})

test('keeps the page from reloading on submit', () => {
  render(
    <StepScreen
      total={1}
      current={1}
      title="Name"
      actionLabel="Continue"
      onSubmit={jest.fn()}
    />,
  )

  const event = new Event('submit', { bubbles: true, cancelable: true })
  screen.getByTestId('step-screen').dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})

test('stays a single column unless asked to split', () => {
  render(
    <StepScreen
      total={2}
      current={1}
      title="Send"
      actionLabel="Continue"
      onSubmit={jest.fn()}
    >
      <p>body</p>
    </StepScreen>,
  )

  const form = screen.getByTestId('step-screen')
  expect(form).toHaveClass('screen')
  expect(form).not.toHaveClass('split')
  expect(screen.getByText('body').parentElement).toHaveClass('main')
  expect(form.querySelector('.aside')).toBeNull()
})

test('splits into a main column and an aside after it', () => {
  render(
    <StepScreen
      total={2}
      current={1}
      title="Send"
      actionLabel="Continue"
      onSubmit={jest.fn()}
      aside={<p>recent</p>}
      split
    >
      <p>body</p>
    </StepScreen>,
  )

  const form = screen.getByTestId('step-screen')
  expect(form).toHaveClass('split')
  const main = screen.getByText('body').parentElement as HTMLElement
  const aside = screen.getByText('recent').parentElement as HTMLElement
  expect(main).toHaveClass('main')
  expect(aside).toHaveClass('aside')
  expect(main.nextElementSibling).toBe(aside)
  expect(within(main).getByRole('heading', { name: 'Send' })).toBeVisible()
})
