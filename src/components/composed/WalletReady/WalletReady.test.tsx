import { render, screen, fireEvent } from '@testing-library/react'

import WalletReady from './WalletReady'

test('closes the flow with a tick and opens the wallet', () => {
  const onOpen = jest.fn()
  render(
    <WalletReady
      title="Your wallet is ready"
      message="Main wallet has been created."
      onOpen={onOpen}
    />,
  )

  expect(screen.getByTestId('success-tile')).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { level: 1, name: 'Your wallet is ready' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Main wallet has been created.')).toBeInTheDocument()
  expect(screen.getByTestId('wallet-ready').querySelector('.note')).toBeNull()

  const open = screen.getByTestId('wallet-ready-open')
  expect(open).toHaveTextContent('Open wallet')
  expect(open).toHaveFocus()
  expect(screen.getByTestId('icon-arrow_up_right')).toBeInTheDocument()

  fireEvent.click(open)
  expect(onOpen).toHaveBeenCalledTimes(1)
})

test('takes its own action label and a note', () => {
  render(
    <WalletReady
      title="Restored"
      message="Back on this device."
      note={<p>Only trust your own files.</p>}
      actionLabel="Unlock wallet"
      onOpen={jest.fn()}
    />,
  )

  expect(screen.getByTestId('wallet-ready-open')).toHaveTextContent(
    'Unlock wallet',
  )
  expect(
    screen.getByText('Only trust your own files.').parentElement,
  ).toHaveClass('note')
})
