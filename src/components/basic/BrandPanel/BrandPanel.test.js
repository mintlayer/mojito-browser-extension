import { render, screen } from '@testing-library/react'
import BrandPanel from './BrandPanel'

describe('BrandPanel', () => {
  it('renders the wordmark', () => {
    render(<BrandPanel />)

    expect(screen.getByTestId('brand-panel')).toHaveTextContent(/^Mojito$/)
  })

  it('renders the blades behind the wordmark', () => {
    const { container } = render(<BrandPanel />)

    expect(container.querySelectorAll('svg')).toHaveLength(1)
    expect(container.querySelector('[aria-hidden="true"] svg')).not.toBeNull()
  })
})
