import { fireEvent, render, screen, within } from '@testing-library/react'

import { badgeOfAsset } from '../../basic/TokenBadge/TokenBadge'
import SwapTokenSheet from './SwapTokenSheet'
import type { SwapTokenSection } from './SwapTokenSheet'

const row = (key: string, extra = {}) => ({
  key,
  badge: badgeOfAsset({ symbol: key, type: 'token' }),
  name: key,
  unlisted: false,
  caption: `${key} caption`,
  balance: null,
  note: null,
  selected: false,
  ...extra,
})

const SECTIONS: SwapTokenSection[] = [
  {
    title: 'In your wallet',
    rows: [row('ML', { balance: '159.67', note: 'Other side' })],
  },
  {
    title: 'Mintlayer tokens',
    rows: [
      row('MUSD', { selected: true }),
      row('qtm8…mwvj', { unlisted: true }),
    ],
  },
]

const renderSheet = (props = {}) => {
  const handlers = {
    onQuery: jest.fn(),
    onPick: jest.fn(),
    onClose: jest.fn(),
  }
  render(
    <SwapTokenSheet
      open
      title="You receive"
      query=""
      sections={SECTIONS}
      emptyNote="Search by symbol or paste a full token ID (tmltk1…)."
      {...handlers}
      {...props}
    />,
  )
  return handlers
}

test('stays closed until asked', () => {
  renderSheet({ open: false })

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('lists the tokens under their sections', () => {
  renderSheet()

  expect(screen.getByRole('dialog', { name: 'You receive' })).toBeVisible()
  expect(screen.getByText('In your wallet')).toBeInTheDocument()
  expect(screen.getByText('Mintlayer tokens')).toBeInTheDocument()
  const rows = screen.getAllByTestId('swap-token-row')
  expect(rows).toHaveLength(3)
  expect(rows[0]).toHaveTextContent('ML caption')
  expect(rows[0]).toHaveTextContent('159.67Other side')
  expect(rows[1]).toHaveAttribute('aria-pressed', 'true')
  expect(rows[0]).toHaveAttribute('aria-pressed', 'false')
  expect(rows[1]).not.toHaveTextContent('Unlisted')
  expect(rows[2]).toHaveTextContent('qtm8…mwvjUnlisted')
})

test('marks only the current token with a check', () => {
  renderSheet()

  const rows = screen.getAllByTestId('swap-token-row')
  expect(rows[1].querySelectorAll('svg')).toHaveLength(
    rows[0].querySelectorAll('svg').length + 1,
  )
})

test('searches as it is typed', () => {
  const { onQuery } = renderSheet({ query: 'mu' })

  const search = screen.getByTestId('swap-token-search')
  expect(search).toHaveValue('mu')
  expect(search).toHaveAccessibleName('Symbol or token ID')
  fireEvent.change(search, { target: { value: 'mus' } })
  expect(onQuery).toHaveBeenCalledWith('mus')
})

test('picks a token', () => {
  const { onPick } = renderSheet()

  fireEvent.click(screen.getAllByTestId('swap-token-row')[2])
  expect(onPick).toHaveBeenCalledWith('qtm8…mwvj')
})

test('closes on Escape', () => {
  const { onClose } = renderSheet()

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(onClose).toHaveBeenCalled()
})

test('says when nothing matches', () => {
  renderSheet({ sections: [] })

  const empty = screen.getByTestId('swap-token-empty')
  expect(empty).toHaveTextContent('No tokens found')
  expect(empty).toHaveTextContent('Search by symbol or paste a full token ID')
  expect(screen.queryByTestId('swap-token-row')).not.toBeInTheDocument()
  expect(
    within(screen.getByRole('dialog')).queryByText('In your wallet'),
  ).toBeNull()
})
