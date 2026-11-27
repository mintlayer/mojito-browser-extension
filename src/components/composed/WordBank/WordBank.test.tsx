import { render, screen, fireEvent } from '@testing-library/react'

import WordBank from './WordBank'

test('offers every word and greys out the ones already used', () => {
  const onPick = jest.fn()
  render(
    <WordBank
      words={['ridge', 'wolf', 'acid']}
      used={['wolf']}
      onPick={onPick}
    />,
  )

  const chips = screen.getAllByTestId('word-bank-chip')
  expect(chips.map((chip) => chip.textContent)).toEqual([
    'ridge',
    'wolf',
    'acid',
  ])
  expect(chips[1]).toBeDisabled()
  expect(chips[0]).toBeEnabled()

  fireEvent.click(chips[2])
  expect(onPick).toHaveBeenCalledWith('acid')
})
