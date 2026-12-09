import { act, fireEvent, render, screen } from '@testing-library/react'

import { AccountContext } from '@Contexts'

import Sidebar from './Sidebar'

jest.mock('@ComposedComponents', () => ({
  Navigation: () => <nav data-testid="navigation" />,
  UpdateButton: () => null,
}))

const ADDRESS = 'tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf'
const writeText = jest.fn()

const renderSidebar = (unlocked = true) =>
  render(
    <AccountContext.Provider
      value={
        {
          accountName: 'Main',
          accountID: 1,
          isAccountUnlocked: () => unlocked,
          addresses: { mlAddresses: { mlReceivingAddresses: [ADDRESS] } },
        } as never
      }
    >
      <Sidebar />
    </AccountContext.Provider>,
  )

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined)
  Object.assign(navigator, { clipboard: { writeText } })
})

test('shows nothing while the wallet is locked', () => {
  const { container } = renderSidebar(false)

  expect(container).toBeEmptyDOMElement()
})

test('names the wallet and copies its first receiving address', async () => {
  renderSidebar()

  expect(screen.getByText('Main')).toBeInTheDocument()
  expect(screen.getByText('tmt1q8ku...ru0cf')).toBeInTheDocument()
  expect(screen.getByTestId('navigation')).toBeInTheDocument()

  await act(async () => {
    fireEvent.click(screen.getByRole('button'))
  })

  expect(writeText).toHaveBeenCalledWith(ADDRESS)
})
