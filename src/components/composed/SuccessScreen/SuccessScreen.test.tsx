import { fireEvent, render, screen, within } from '@testing-library/react'

import SuccessScreen from './SuccessScreen'

test('says it went well and offers its way on', () => {
  const back = jest.fn()
  const view = jest.fn()
  render(
    <SuccessScreen
      title="Sent"
      message="1 ML is on its way."
      note={<span>TX abc</span>}
      dataTestId="done"
      actions={[
        { label: 'Back to wallet', onClick: back, dataTestId: 'back' },
        {
          label: 'View transaction',
          onClick: view,
          dataTestId: 'view',
          alternate: true,
          outward: true,
        },
      ]}
    />,
  )

  const done = screen.getByTestId('done')
  expect(within(done).getByTestId('success-tile')).toBeInTheDocument()
  expect(
    within(done).getByRole('heading', { level: 1, name: 'Sent' }),
  ).toBeInTheDocument()
  expect(within(done).getByText('1 ML is on its way.')).toBeInTheDocument()
  expect(within(done).getByText('TX abc')).toBeInTheDocument()

  expect(
    within(screen.getByTestId('back')).queryByTestId('icon-arrow_up_right'),
  ).toBeNull()
  expect(
    within(screen.getByTestId('view')).getByTestId('icon-arrow_up_right'),
  ).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('back'))
  fireEvent.click(screen.getByTestId('view'))
  expect(back).toHaveBeenCalledTimes(1)
  expect(view).toHaveBeenCalledTimes(1)
})

test('leaves the note out when there is none', () => {
  render(
    <SuccessScreen
      title="Ready"
      message="All set."
      dataTestId="done"
      actions={[
        {
          label: 'Open wallet',
          onClick: jest.fn(),
          dataTestId: 'open',
          autoFocus: true,
        },
      ]}
    />,
  )

  expect(screen.getByTestId('done').querySelector('.note')).toBeNull()
  expect(screen.getByTestId('open')).toHaveFocus()
})

test('keeps the tile apart from the words so they can sit side by side', () => {
  render(
    <SuccessScreen
      title="Sent"
      message="On its way."
      dataTestId="done"
      actions={[{ label: 'Back', onClick: jest.fn(), dataTestId: 'back' }]}
    />,
  )

  const visual = screen.getByTestId('success-tile').parentElement as HTMLElement
  const text = screen.getByRole('heading', { name: 'Sent' })
    .parentElement as HTMLElement
  expect(visual).toHaveClass('visual')
  expect(text).toHaveClass('text')
  expect(visual.nextElementSibling).toBe(text)
  expect(within(text).getByText('On its way.')).toBeInTheDocument()
  expect(screen.getByTestId('back').parentElement).toHaveClass('footer')
  expect(screen.getByTestId('done').firstElementChild).toHaveClass('layout')
})
