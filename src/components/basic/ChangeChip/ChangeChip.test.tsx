import { render, screen } from '@testing-library/react'
import ChangeChip from './ChangeChip'

test.each([
  ['up', false],
  ['flat', false],
  ['down', true],
] as const)('a %s change reads in its tone', (tone, falling) => {
  render(
    <ChangeChip
      text="+1.00%"
      tone={tone}
    />,
  )
  const chip = screen.getByTestId('change-chip')
  expect(chip).toHaveTextContent('24h+1.00%')
  expect(chip.classList.contains('falling')).toBe(falling)
  expect(screen.getByText('+1.00%')).toHaveClass(tone)
})
