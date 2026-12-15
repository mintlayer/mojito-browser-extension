import { render, screen } from '@testing-library/react'

import SegmentBar from './SegmentBar'

test('fills segments from the left and reads as one progress bar', () => {
  render(
    <SegmentBar
      total={4}
      filled={2}
      label="Step 2 of 4"
    />,
  )

  const bar = screen.getByRole('progressbar', { name: 'Step 2 of 4' })
  expect(bar).toHaveAttribute('aria-valuemin', '0')
  expect(bar).toHaveAttribute('aria-valuemax', '4')
  expect(bar).toHaveAttribute('aria-valuenow', '2')

  const segments = Array.from(bar.children)
  expect(segments).toHaveLength(4)
  expect(segments.map((segment) => segment.className)).toEqual([
    'segment filled',
    'segment filled',
    'segment ',
    'segment ',
  ])
})
