import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'

import TabBar, { isTabRoot } from './TabBar'

const Where = () => <span data-testid="where">{useLocation().pathname}</span>

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TabBar />
      <Where />
    </MemoryRouter>,
  )

const currentTabs = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-current') === 'page')

test('lists the wallet sections in order', () => {
  renderAt('/dashboard')

  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Wallet',
    'Swap',
    'Staking',
    'Activity',
    'Settings',
  ])
})

test.each([
  ['/dashboard', 'wallet'],
  ['/asset/Bitcoin', 'wallet'],
  ['/send/amount', 'wallet'],
  ['/receive', 'wallet'],
  ['/wallet/Mintlayer/locked-balance', 'wallet'],
  ['/wallet/Mintlayer/order-swap', 'swap'],
  ['/staking', 'staking'],
  ['/wallet/Mintlayer/staking/create-delegation', 'staking'],
  ['/wallet/Mintlayer/staking/abc/withdraw', 'staking'],
  ['/stakingx', 'wallet'],
  ['/activity', 'activity'],
  ['/transaction/Mintlayer/abc', 'activity'],
  ['/settings', 'settings'],
])('marks %s as part of the %s tab', (path, id) => {
  renderAt(path)

  const current = currentTabs()
  expect(current).toHaveLength(1)
  expect(current[0]).toHaveAttribute('data-testid', `tab-${id}`)
})

test.each([
  ['tab-wallet', '/dashboard'],
  ['tab-swap', '/wallet/Mintlayer/order-swap'],
  ['tab-staking', '/staking'],
  ['tab-activity', '/activity'],
  ['tab-settings', '/settings'],
])('%s opens %s', (testId, path) => {
  renderAt('/asset/Bitcoin')

  fireEvent.click(screen.getByTestId(testId))

  expect(screen.getByTestId('where')).toHaveTextContent(path)
  expect(screen.getByTestId(testId)).toHaveAttribute('aria-current', 'page')
})

test.each([
  ['/dashboard', true],
  ['/wallet/Mintlayer/order-swap', true],
  ['/staking', true],
  ['/activity', true],
  ['/settings', true],
  ['/asset/Bitcoin', false],
  ['/transaction/Mintlayer/abc', false],
  ['/wallet/Mintlayer/staking/create-delegation', false],
])('isTabRoot(%s) is %s', (path, root) => {
  expect(isTabRoot(path)).toBe(root)
})
