import { render, screen, fireEvent } from '@testing-library/react'
import ChoiceSheet from './ChoiceSheet'

const choices = [
  {
    id: 'mainnet',
    label: 'Mainnet',
    description: 'Real Mintlayer and Bitcoin',
  },
  { id: 'testnet', label: 'Testnet', description: 'Test coins, worth nothing' },
]

test('ticks the selected choice and reports a pick', () => {
  const onPick = jest.fn()
  render(
    <ChoiceSheet
      open
      title="Network"
      choices={choices}
      selected="mainnet"
      onPick={onPick}
      onClose={jest.fn()}
    />,
  )
  expect(screen.getByRole('radio', { name: /Mainnet/ })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  fireEvent.click(screen.getByRole('radio', { name: /Testnet/ }))
  expect(onPick).toHaveBeenCalledWith('testnet')
})

test('draws nothing when closed', () => {
  render(
    <ChoiceSheet
      open={false}
      title="Network"
      choices={choices}
      selected="mainnet"
      onPick={jest.fn()}
      onClose={jest.fn()}
    />,
  )
  expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
})
