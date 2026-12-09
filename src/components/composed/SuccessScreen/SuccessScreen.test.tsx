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
