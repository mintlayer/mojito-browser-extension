import { render, fireEvent, screen } from '@testing-library/react'
import BeSheet from './BeSheet'

test('renders title and children when open', () => {
  render(
    <BeSheet
      open
      onClose={() => {}}
      title="Transaction detail"
    >
      <p>body</p>
    </BeSheet>,
  )
  expect(document.body.querySelector('[class*="title"]')).toHaveTextContent(
    'Transaction detail',
  )
  expect(document.body).toHaveTextContent('body')
})

test('renders nothing when closed', () => {
  const { container } = render(
    <BeSheet
      open={false}
      onClose={() => {}}
    >
      <p>body</p>
    </BeSheet>,
  )
  expect(container).toBeEmptyDOMElement()
})

test('backdrop click closes the sheet', () => {
  const onClose = jest.fn()
  render(
    <BeSheet
      open
      onClose={onClose}
    >
      <p>body</p>
    </BeSheet>,
  )
  fireEvent.click(document.body.querySelector('[class*="backdrop"]')!)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('names the dialog after its title', () => {
  render(
    <BeSheet
      open
      onClose={() => {}}
      title="Confirm with your password"
      label="Sign"
    >
      <p>body</p>
    </BeSheet>,
  )
  expect(
    screen.getByRole('dialog', { name: 'Confirm with your password' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { name: 'Confirm with your password' }),
  ).toBeInTheDocument()
})

test('names an untitled dialog after its label', () => {
  render(
    <BeSheet
      open
      onClose={() => {}}
      label="Choose an asset"
    >
      <p>body</p>
    </BeSheet>,
  )
  expect(screen.getByRole('dialog', { name: 'Choose an asset' })).toBeVisible()
})
