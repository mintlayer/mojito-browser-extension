import { render, screen } from '@testing-library/react'

import AllocationBar from './AllocationBar'

const slice = (id: string, share: number, percent = `${share * 100}%`) => ({
  id,
  label: id.toUpperCase(),
  share,
  percent,
})

const SLICES = [
  slice('Mintlayer', 0.5),
  slice('Bitcoin', 0.2),
  slice('tok1', 0.1),
  slice('tok2', 0.1),
  slice('tok3', 0.05),
  slice('other', 0.05),
]

const segments = () => screen.getAllByTestId('allocation-segment')

test('draws a segment per slice sized by its share', () => {
  render(<AllocationBar slices={SLICES} />)

  expect(segments().map((segment) => segment.style.flexGrow)).toEqual([
    '0.5',
    '0.2',
    '0.1',
    '0.1',
    '0.05',
    '0.05',
  ])
})

test('paints coins in their chain colors and cycles the rest', () => {
  render(<AllocationBar slices={SLICES} />)

  expect(segments().map((segment) => segment.style.background)).toEqual([
    'var(--mo-chain-ml)',
    'var(--mo-chain-btc)',
    'var(--mo-chain-ml-light)',
    'var(--mo-ink-400)',
    'var(--mo-ink-200)',
    'var(--mo-chain-ml-light)',
  ])
})

test('names each slice with its share and matching color', () => {
  render(
    <AllocationBar slices={[slice('Bitcoin', 0.75), slice('tok', 0.25)]} />,
  )

  const items = screen.getAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual([
    'BITCOIN75%',
    'TOK25%',
  ])
  expect((items[1].firstChild as HTMLElement).style.background).toBe(
    'var(--mo-chain-ml-light)',
  )
  expect(screen.getByTestId('allocation')).toHaveTextContent('Allocation')
})

test('keeps the shares to itself while balances are hidden', () => {
  render(
    <AllocationBar
      slices={[slice('Bitcoin', 0.75), slice('tok', 0.25)]}
      hidden
    />,
  )

  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent),
  ).toEqual(['BITCOIN', 'TOK'])
  expect(segments()).toHaveLength(2)
})
