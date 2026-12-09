import { render, screen } from '@testing-library/react'
import PoolTag from './PoolTag'

test.each(['accent', 'pending', 'warn', 'dashed'] as const)(
  'tags in the %s tone',
  (tone) => {
    render(
      <PoolTag
        label="Active"
        tone={tone}
      />,
    )
    expect(screen.getByTestId('pool-tag')).toHaveClass(tone)
  },
)

test('tags plainly by default', () => {
  render(<PoolTag label="APY 9.6%" />)
  expect(screen.getByTestId('pool-tag')).toHaveTextContent('APY 9.6%')
  expect(screen.getByTestId('pool-tag').className).toBe('tag')
})
