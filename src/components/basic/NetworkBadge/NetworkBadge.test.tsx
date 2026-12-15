import { render, screen } from '@testing-library/react'
import NetworkBadge from './NetworkBadge'

test('says Testnet on testnet', () => {
  render(<NetworkBadge isTestnet />)
  expect(screen.getByTestId('network-badge')).toHaveTextContent('Testnet')
})

test('stays quiet on mainnet', () => {
  const { container } = render(<NetworkBadge isTestnet={false} />)
  expect(container).toBeEmptyDOMElement()
})
