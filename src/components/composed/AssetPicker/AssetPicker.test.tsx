import { fireEvent, render, screen } from '@testing-library/react'
import AssetPicker from './AssetPicker'

test('shows the chosen asset and offers another', () => {
  const onClick = jest.fn()
  render(
    <AssetPicker
      badge={{ color: 'var(--mo-chain-ml)', label: null, mark: true }}
      name="Mintlayer (Testnet)"
      caption="Mintlayer testnet"
      onClick={onClick}
    />,
  )

  expect(screen.getByText('Asset')).toBeInTheDocument()
  const row = screen.getByRole('button', {
    name: 'Asset: Mintlayer (Testnet). Choose another',
  })
  expect(row).toHaveTextContent('Mintlayer (Testnet)Mintlayer testnet')
  expect(screen.getByTestId('token-badge')).toBeInTheDocument()
  expect(screen.getByTestId('icon-chevron_d')).toBeInTheDocument()

  fireEvent.click(row)
  expect(onClick).toHaveBeenCalledTimes(1)
})
