import { act, fireEvent, render, screen, within } from '@testing-library/react'

import HtlcSecretCard from './HtlcSecretCard'

const SECRET = 'a'.repeat(64)
const SECRET_HASH = 'b'.repeat(40)

const rowOf = (label: string) =>
  screen.getByText(label).parentElement as HTMLElement

test('shows the secret and its hash, and asks to keep the secret', () => {
  render(
    <HtlcSecretCard
      secret={SECRET}
      secretHash={SECRET_HASH}
    />,
  )

  const card = screen.getByTestId('htlc-secret')
  expect(within(card).getByText('HTLC secret generated')).toBeInTheDocument()
  expect(within(rowOf('Secret')).getByText(SECRET)).toBeInTheDocument()
  expect(
    within(rowOf('Secret hash')).getByText(SECRET_HASH),
  ).toBeInTheDocument()
  expect(card).toHaveTextContent(
    'Save this secret. You need it to claim the HTLC later.',
  )
})

test('copies each value from its own row', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined)
  Object.assign(navigator, { clipboard: { writeText } })
  render(
    <HtlcSecretCard
      secret={SECRET}
      secretHash={SECRET_HASH}
    />,
  )

  await act(async () => {
    fireEvent.click(within(rowOf('Secret')).getByLabelText('Copy to clipboard'))
  })
  await act(async () => {
    fireEvent.click(
      within(rowOf('Secret hash')).getByLabelText('Copy to clipboard'),
    )
  })

  expect(writeText.mock.calls).toStrictEqual([[SECRET], [SECRET_HASH]])
})
