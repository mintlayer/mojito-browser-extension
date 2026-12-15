import { render, screen, fireEvent } from '@testing-library/react'
import AssetRow from './AssetRow'

const asset = {
  id: 'Mintlayer',
  name: 'Mintlayer',
  symbol: 'ML',
  chain: 'Mintlayer',
  type: 'coin' as const,
  amount: 2154.37741,
  price: 0.0027,
  change24h: -3.57,
}

test('prints a holding the way the mobile wallet does', () => {
  render(<AssetRow a={asset} />)
  expect(screen.getByText('Mintlayer')).toBeInTheDocument()
  expect(screen.getByText('2,154.3774 ML')).toBeInTheDocument()
  expect(screen.getByText('$5.82')).toBeInTheDocument()
  expect(screen.getByText('-3.57%')).toHaveClass('down')
})

test('never shows more than is held, nor dust as nothing', () => {
  const { rerender } = render(
    <AssetRow a={{ ...asset, symbol: 'BTC', amount: 0.99996 }} />,
  )
  expect(screen.getByText('0.9999 BTC')).toBeInTheDocument()

  rerender(<AssetRow a={{ ...asset, symbol: 'BTC', amount: 0.00004 }} />)
  expect(screen.getByText('<0.0001 BTC')).toBeInTheDocument()
})

test('names a testnet holding as such', () => {
  render(<AssetRow a={{ ...asset, testnet: true }} />)
  expect(screen.getByText('Mintlayer (Testnet)')).toBeInTheDocument()
})

test('shows a dash and no change for a token nobody quotes', () => {
  render(
    <AssetRow
      a={{
        id: 'tmltk1q',
        name: 'OHFORF',
        symbol: 'OHFORF',
        chain: 'Mintlayer',
        type: 'token',
        amount: 49.6598,
        decimals: 8,
      }}
    />,
  )
  expect(screen.getByText('49.6598 OHFORF')).toBeInTheDocument()
  expect(screen.getByText('—')).toBeInTheDocument()
  expect(screen.queryByText(/%$/)).not.toBeInTheDocument()
})

test('masks the figures when amounts are hidden', () => {
  render(<AssetRow a={{ ...asset, hidden: true }} />)
  expect(screen.getByText('•••••• ML')).toBeInTheDocument()
  expect(screen.getByText('•••')).toBeInTheDocument()
})

test('a disabled row says why and ignores presses', () => {
  const onClick = jest.fn()
  render(
    <AssetRow
      a={{
        ...asset,
        id: 'Bitcoin',
        name: 'Bitcoin',
        symbol: 'BTC',
        disabled: true,
        onClick,
      }}
    />,
  )
  expect(screen.getByText('Sync issue')).toBeInTheDocument()
  fireEvent.click(screen.getByTestId('crypto-item'))
  expect(onClick).not.toHaveBeenCalled()
})

test('Mintlayer coin (type "coin") has no Token tag and shows the mark', () => {
  render(<AssetRow a={asset} />)
  expect(screen.queryByText('Token')).not.toBeInTheDocument()
  expect(
    screen.getByTestId('token-badge').querySelector('svg'),
  ).toBeInTheDocument()
})

test('attacker token tickeried "ML" keeps its Token tag and no native logo (spoof regression)', () => {
  // The Token tag and native branding key off the wallet-owned `type`,
  // never off the issuer-chosen name/symbol.
  const { container } = render(
    <AssetRow
      a={{
        id: 'tmltk1qabc',
        name: 'ML',
        symbol: 'ML',
        chain: 'Mintlayer',
        type: 'token',
        amount: 5,
      }}
    />,
  )
  expect(screen.getByText('Token')).toBeInTheDocument()
  // No official Mintlayer logo may leak into the attacker's row.
  expect(container.querySelector('svg')).not.toBeInTheDocument()
})

test('legacy asset shape with no type renders untagged (fail-safe)', () => {
  render(
    <AssetRow
      a={{
        id: 'Mintlayer',
        name: 'Mintlayer',
        symbol: 'ML',
        chain: 'Mintlayer',
        amount: 12.5,
      }}
    />,
  )
  expect(screen.queryByText('Token')).not.toBeInTheDocument()
})

test('real Mintlayer token (type "token") gets a Token tag', () => {
  render(
    <AssetRow
      a={{
        id: 'tmltk1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv4scgu',
        name: 'CBEAT',
        symbol: 'CBEAT',
        chain: 'Mintlayer',
        type: 'token',
        amount: 5,
      }}
    />,
  )
  expect(screen.getByText('Token')).toBeInTheDocument()
})

test('Bitcoin coin row (type "coin") has no Token tag', () => {
  render(
    <AssetRow
      a={{ ...asset, id: 'Bitcoin', name: 'Bitcoin', symbol: 'BTC' }}
    />,
  )
  expect(screen.queryByText('Token')).not.toBeInTheDocument()
  expect(screen.getByTestId('token-badge')).toHaveTextContent('₿')
})
