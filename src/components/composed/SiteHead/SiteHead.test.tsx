import { render, screen, within } from '@testing-library/react'
import SiteHead from './SiteHead'

test('names the site by its host, with its origin in full', () => {
  render(
    <SiteHead
      site={{
        host: 'bridge.mintlayer.org',
        origin: 'https://bridge.mintlayer.org',
      }}
    />,
  )

  const head = screen.getByTestId('connect-site')
  expect(
    within(head).getByRole('heading', { name: 'bridge.mintlayer.org' }),
  ).toBeInTheDocument()
  expect(
    within(head).getByText('https://bridge.mintlayer.org'),
  ).toBeInTheDocument()
  expect(within(head).getByTestId('icon-globe')).toBeInTheDocument()
})

test('says when the site is not known', () => {
  render(<SiteHead site={null} />)

  const head = screen.getByTestId('connect-site')
  expect(
    within(head).getByRole('heading', { name: 'Unknown website' }),
  ).toBeInTheDocument()
  expect(head.querySelectorAll('p')).toHaveLength(0)
})
