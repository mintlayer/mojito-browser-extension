import { render, screen, fireEvent } from '@testing-library/react'

import SeedPhrasePanel from './SeedPhrasePanel'

const WORDS = ['ridge', 'wolf', 'acid', 'lamp', 'sun']

test('keeps the words out of the page until revealed', () => {
  const onReveal = jest.fn()
  render(
    <SeedPhrasePanel
      words={WORDS}
      revealed={false}
      onReveal={onReveal}
    />,
  )

  WORDS.forEach((word) =>
    expect(screen.queryByText(word)).not.toBeInTheDocument(),
  )
  expect(
    screen.getAllByTestId('seed-word-cell').map((cell) => cell.textContent),
  ).toEqual(['1••••', '2•••••', '3••••••', '4•••••••', '5••••'])
  expect(screen.getByTestId('seed-word-grid').parentElement).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  expect(
    screen.getByText('Make sure nobody is watching your screen.'),
  ).toBeInTheDocument()
  expect(screen.getByTestId('icon-eye_off')).toHaveAttribute(
    'stroke',
    'var(--mo-accent)',
  )

  fireEvent.click(screen.getByTestId('seed-phrase-reveal'))
  expect(onReveal).toHaveBeenCalledTimes(1)
})

test('shows the words once revealed, without the veil', () => {
  render(
    <SeedPhrasePanel
      words={WORDS}
      revealed
      onReveal={jest.fn()}
    />,
  )

  WORDS.forEach((word) => expect(screen.getByText(word)).toBeInTheDocument())
  expect(screen.queryByTestId('seed-phrase-reveal')).not.toBeInTheDocument()
  expect(
    screen.getByTestId('seed-word-grid').parentElement,
  ).not.toHaveAttribute('aria-hidden')
})

test('waits for the phrase before it can be revealed', () => {
  const { rerender } = render(
    <SeedPhrasePanel
      words={[]}
      revealed={false}
      onReveal={jest.fn()}
    />,
  )
  expect(screen.getAllByTestId('seed-word-cell')).toHaveLength(12)
  expect(screen.getByTestId('seed-phrase-reveal')).toBeDisabled()

  rerender(
    <SeedPhrasePanel
      words={[]}
      revealed
      onReveal={jest.fn()}
      placeholderCount={24}
    />,
  )
  expect(screen.getAllByTestId('seed-word-cell')).toHaveLength(24)
  expect(screen.getAllByTestId('seed-word-cell')[0]).toHaveTextContent('••••')
})
