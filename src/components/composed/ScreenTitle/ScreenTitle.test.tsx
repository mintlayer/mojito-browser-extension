import { render, screen } from '@testing-library/react'
import ScreenTitle from './ScreenTitle'

test('names the screen with whatever stands opposite', () => {
  render(
    <ScreenTitle
      title="Mintlayer"
      trailing={<span>Testnet</span>}
    />,
  )
  expect(
    screen.getByRole('heading', { level: 1, name: 'Mintlayer' }),
  ).toBeInTheDocument()
  expect(screen.getByTestId('screen-title')).toHaveTextContent(
    'MintlayerTestnet',
  )
})

test('stands alone without anything opposite', () => {
  render(<ScreenTitle title="Bitcoin" />)
  expect(screen.getByTestId('screen-title').children).toHaveLength(1)
})
