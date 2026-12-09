import { render, screen } from '@testing-library/react'

import FillBar from './FillBar'

const fillOf = () =>
  screen.getByTestId('fill-bar').firstElementChild as HTMLElement

test('fills the track to the share that is left', () => {
  render(<FillBar percent={64} />)

  expect(fillOf().style.width).toBe('64%')
})

test('keeps a sliver showing for an almost empty order', () => {
  render(<FillBar percent={0} />)

  expect(fillOf().style.width).toBe('2%')
})

test('shows the smallest visible fill as it is', () => {
  render(<FillBar percent={2} />)

  expect(fillOf().style.width).toBe('2%')
})
