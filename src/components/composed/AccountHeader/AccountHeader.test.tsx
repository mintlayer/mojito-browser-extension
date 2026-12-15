import { render, screen, fireEvent } from '@testing-library/react'
import AccountHeader from './AccountHeader'

const renderHeader = (props = {}) => {
  const handlers = { onToggleHidden: jest.fn() }
  render(
    <AccountHeader
      name="Main wallet"
      isTestnet={false}
      hidden={false}
      {...handlers}
      {...props}
    />,
  )
  return handlers
}

test('names the wallet and shows no badge on mainnet', () => {
  renderHeader()
  expect(screen.getByText('Main wallet')).toBeInTheDocument()
  expect(screen.queryByTestId('network-badge')).not.toBeInTheDocument()
})

test('names a wallet that has no name', () => {
  renderHeader({ name: '' })
  expect(screen.getByTestId('account-name')).toHaveTextContent('Unnamed wallet')
})

test('marks testnet', () => {
  renderHeader({ isTestnet: true })
  expect(screen.getByTestId('network-badge')).toHaveTextContent('Testnet')
})

test('toggles the amounts', () => {
  const { onToggleHidden } = renderHeader()
  expect(screen.getByTestId('toggle-hidden')).toHaveAccessibleName(
    'Hide amounts',
  )
  expect(screen.getByTestId('icon-eye')).toBeInTheDocument()
  fireEvent.click(screen.getByTestId('toggle-hidden'))
  expect(onToggleHidden).toHaveBeenCalledTimes(1)
})

test('offers to show the amounts once they are hidden', () => {
  renderHeader({ hidden: true })
  expect(screen.getByTestId('toggle-hidden')).toHaveAccessibleName(
    'Show amounts',
  )
  expect(screen.getByTestId('icon-eye_off')).toBeInTheDocument()
})

test('the wallet name is plain text, not a control', () => {
  renderHeader()
  expect(screen.getByTestId('account-name').tagName).toBe('SPAN')
  expect(
    screen.queryByRole('button', { name: /Main wallet/ }),
  ).not.toBeInTheDocument()
})

test('puts extra controls before the amounts toggle', () => {
  renderHeader({ children: <button type="button">Refresh</button> })

  const buttons = screen.getAllByRole('button')
  expect(
    buttons.map((b) => b.textContent || b.getAttribute('aria-label')),
  ).toEqual(['Refresh', 'Hide amounts'])
})
