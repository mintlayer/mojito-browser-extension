import { fireEvent, render, screen } from '@testing-library/react'

import { badgeOfAsset } from '../../basic/TokenBadge/TokenBadge'
import SwapTokenChip from './SwapTokenChip'

test('shows the token and opens the picker', () => {
  const onClick = jest.fn()
  render(
    <SwapTokenChip
      badge={badgeOfAsset({ symbol: 'MUSD', type: 'token' })}
      name="MUSD"
      unlisted={false}
      onClick={onClick}
      dataTestId="swap-get-token"
    />,
  )

  const chip = screen.getByTestId('swap-get-token')
  expect(chip).toHaveTextContent('MUSD')
  expect(chip).not.toHaveTextContent('Unlisted')

  fireEvent.click(chip)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('flags a token outside the list', () => {
  render(
    <SwapTokenChip
      badge={badgeOfAsset({ symbol: 'qtm8', type: 'token' })}
      name="qtm8…mwvj"
      unlisted
      onClick={() => {}}
      dataTestId="swap-get-token"
    />,
  )

  expect(screen.getByTestId('swap-get-token')).toHaveTextContent(
    'qtm8…mwvjUnlisted',
  )
})
