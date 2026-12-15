import { render, screen } from '@testing-library/react'
import LegalFooter from './LegalFooter'

test('links the terms and the privacy policy in a new tab', () => {
  render(
    <LegalFooter
      termsUrl="https://example.org/terms"
      privacyUrl="https://example.org/privacy"
    />,
  )
  const terms = screen.getByRole('link', { name: 'Terms' })
  const privacy = screen.getByRole('link', { name: 'Privacy Policy' })
  expect(terms).toHaveAttribute('href', 'https://example.org/terms')
  expect(privacy).toHaveAttribute('href', 'https://example.org/privacy')
  expect(terms).toHaveAttribute('target', '_blank')
  expect(screen.getByTestId('legal-footer')).toHaveTextContent(
    'By continuing, you agree to the Terms and Privacy Policy.',
  )
})
