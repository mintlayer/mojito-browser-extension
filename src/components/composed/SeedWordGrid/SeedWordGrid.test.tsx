import { render, screen, fireEvent } from '@testing-library/react'

import SeedWordGrid, { wordCells } from './SeedWordGrid'

test('numbers each word in order', () => {
  render(<SeedWordGrid cells={wordCells(['ridge', 'wolf', 'acid'])} />)

  const cells = screen.getAllByTestId('seed-word-cell')
  expect(cells.map((cell) => cell.textContent)).toEqual([
    '1ridge',
    '2wolf',
    '3acid',
  ])
  expect(screen.getByTestId('seed-word-grid').tagName).toBe('OL')
  expect(cells[0].firstElementChild?.tagName).toBe('DIV')
  expect(cells[0].firstElementChild).not.toHaveAttribute('aria-label')
  expect(cells[0].firstElementChild?.className).toBe('cell')
  expect(screen.getByText('ridge').className).toBe('word ')
})

test('draws empty and filled slots and takes a filled one back', () => {
  const takeBack = jest.fn()
  render(
    <SeedWordGrid
      cells={[
        { word: 'ridge' },
        { word: null, slot: true },
        { word: 'wolf', slot: true, onClick: takeBack },
      ]}
    />,
  )

  const empty = screen.getByLabelText('Word 2, missing')
  expect(empty.tagName).toBe('DIV')
  expect(empty.className).toBe('cell emptySlot')
  expect(screen.getByText('—')).toHaveClass('blank')

  const filled = screen.getByRole('button', { name: 'Word 3, wolf' })
  expect(filled).toHaveAttribute('type', 'button')
  expect(filled.className).toBe('cell filledSlot pressable')

  fireEvent.click(filled)
  expect(takeBack).toHaveBeenCalledTimes(1)
})
