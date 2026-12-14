import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import {
  AccountContext,
  BitcoinContext,
  MintlayerContext,
  SettingsContext,
} from '@Contexts'

import ReceivePage from './ReceivePage'

const ADDRESSES = {
  btcAddresses: {
    btcReceivingAddresses: [{ bc1qfirst: {} }, { bc1qfresh: {} }],
    btcChangeAddresses: [],
  },
  mlAddresses: {
    mlReceivingAddresses: ['mtc1qfirst', 'mtc1qfresh'],
    mlChangeAddresses: [],
  },
}

const tree = ({
  state,
  network = 'mainnet',
  account = { addresses: ADDRESSES, accountID: 'acc' },
  btcUnused = { receivingAddress: 'bc1qfresh' },
  mlUnused = { receive: 'mtc1qfresh' },
} = {}) => (
  <AccountContext.Provider value={account}>
    <SettingsContext.Provider value={{ networkType: network }}>
      <BitcoinContext.Provider value={{ unusedAddresses: btcUnused }}>
        <MintlayerContext.Provider value={{ unusedAddresses: mlUnused }}>
          <MemoryRouter initialEntries={[{ pathname: '/receive', state }]}>
            <ReceivePage />
          </MemoryRouter>
        </MintlayerContext.Provider>
      </BitcoinContext.Provider>
    </SettingsContext.Provider>
  </AccountContext.Provider>
)

const address = () => screen.getByTestId('receive-address').textContent

beforeEach(() => {
  Object.assign(navigator, {
    clipboard: { writeText: jest.fn().mockResolvedValue(undefined) },
    share: undefined,
  })
})

afterEach(() => {
  jest.useRealTimers()
})

test('opens on Mintlayer with its first unused address', () => {
  render(tree())

  expect(screen.getByRole('heading', { name: 'Receive' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Asset: Mintlayer. Choose another' }),
  ).toBeInTheDocument()
  expect(address()).toBe('mtc1qfresh')
  expect(screen.getByTestId('qr-code').querySelector('svg')).toBeTruthy()
  expect(screen.getByText('Mintlayer address')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Send only ML and other Mintlayer assets to this address. Anything else will be lost.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByTestId('receive-share')).not.toBeInTheDocument()
})

test('opens on Bitcoin when it comes from Bitcoin, on testnet', () => {
  render(tree({ state: { chain: 'Bitcoin' }, network: 'testnet' }))

  expect(address()).toBe('bc1qfresh')
  expect(screen.getByText('Bitcoin testnet address')).toBeInTheDocument()
  expect(screen.getByTestId('asset-picker')).toHaveTextContent(
    'Bitcoin (Testnet)Bitcoin testnet',
  )
})

test('switches chain from the asset sheet', () => {
  render(tree())

  fireEvent.click(screen.getByTestId('asset-picker'))
  expect(screen.getByRole('radio', { name: /Mintlayer/ })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  fireEvent.click(screen.getByRole('radio', { name: /Bitcoin/ }))

  expect(address()).toBe('bc1qfresh')
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
})

test('closes the asset sheet without a change', () => {
  render(tree())

  fireEvent.click(screen.getByTestId('asset-picker'))
  fireEvent.click(document.querySelector('.backdrop'))

  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  expect(address()).toBe('mtc1qfresh')
})

test('never shows an address the wallet did not derive', () => {
  render(
    tree({
      state: { chain: 'Bitcoin' },
      btcUnused: { receivingAddress: 'bc1qattacker' },
    }),
  )

  expect(address()).toBe('bc1qfirst')
})

test('shows the first address until the unused one is known, then keeps it', () => {
  const { rerender } = render(tree({ mlUnused: {} }))
  expect(address()).toBe('mtc1qfirst')

  rerender(tree({ mlUnused: { receive: 'mtc1qfresh' } }))
  expect(address()).toBe('mtc1qfresh')

  rerender(tree({ mlUnused: { receive: 'mtc1qfirst' } }))
  expect(address()).toBe('mtc1qfresh')
})

test('pins a new address for another wallet or network', () => {
  const { rerender } = render(tree())
  expect(address()).toBe('mtc1qfresh')

  rerender(tree({ network: 'testnet', mlUnused: { receive: 'mtc1qfirst' } }))
  expect(address()).toBe('mtc1qfirst')
})

test('waits for the wallet to have an address', () => {
  render(tree({ account: {}, btcUnused: undefined, mlUnused: undefined }))

  expect(screen.getByTestId('receive-preparing')).toHaveTextContent(
    'Preparing your address…',
  )
  expect(screen.queryByTestId('qr-code')).not.toBeInTheDocument()
})

test('waits for Bitcoin addresses too', () => {
  render(tree({ state: { chain: 'Bitcoin' }, account: {} }))

  expect(screen.getByTestId('receive-preparing')).toBeInTheDocument()
})

test('copies the address and says so for a moment', async () => {
  jest.useFakeTimers()
  render(tree())

  await act(async () => {
    fireEvent.click(screen.getByTestId('receive-copy'))
  })
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('mtc1qfresh')
  expect(screen.getByTestId('receive-copy')).toHaveTextContent('Copied')

  await act(async () => {
    fireEvent.click(screen.getByTestId('receive-copy'))
  })
  act(() => {
    jest.advanceTimersByTime(1400)
  })
  expect(screen.getByTestId('receive-copy')).toHaveTextContent('Copy')
})

test('never says it copied what the clipboard refused', async () => {
  navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'))
  render(tree())

  await act(async () => {
    fireEvent.click(screen.getByTestId('receive-copy'))
  })
  expect(screen.getByTestId('receive-copy')).toHaveTextContent('Copy')
})

test('shares the address where the browser can', async () => {
  navigator.share = jest
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('cancelled'))
  render(tree())

  await act(async () => {
    fireEvent.click(screen.getByTestId('receive-share'))
  })
  await act(async () => {
    fireEvent.click(screen.getByTestId('receive-share'))
  })
  expect(navigator.share).toHaveBeenCalledWith({ text: 'mtc1qfresh' })
  expect(navigator.share).toHaveBeenCalledTimes(2)
})

test('keeps the code beside the address details for the wide view', () => {
  render(tree())

  const main = screen.getByTestId('qr-code').closest('.main')
  const details = screen.getByTestId('receive-address').closest('.details')
  expect(main).toContainElement(
    screen.getByRole('heading', { name: 'Receive' }),
  )
  expect(main).toContainElement(screen.getByTestId('asset-picker'))
  expect(details).toContainElement(screen.getByTestId('receive-copy'))
  expect(main.nextElementSibling).toBe(details)
})

test('waits for an address in the details column without a code', () => {
  render(tree({ account: { addresses: {}, accountID: 'acc' }, mlUnused: {} }))

  expect(screen.queryByTestId('qr-code')).not.toBeInTheDocument()
  expect(screen.getByTestId('receive-preparing').parentElement).toHaveClass(
    'details',
  )
})
