import { fireEvent, render, screen } from '@testing-library/react'
import Sheet from './Sheet'

test('renders nothing when closed', () => {
  const { container } = render(
    <Sheet
      open={false}
      onClose={() => {}}
    >
      <p>content</p>
    </Sheet>,
  )
  expect(container).toBeEmptyDOMElement()
})

test('renders children when open and closes on backdrop click', () => {
  const onClose = jest.fn()
  render(
    <Sheet
      open
      onClose={onClose}
    >
      <p>sheet content</p>
    </Sheet>,
  )
  expect(document.body).toHaveTextContent('sheet content')
  const backdrop = document.body.querySelector('[class*="backdrop"]')!
  fireEvent.click(backdrop)
  expect(onClose).toHaveBeenCalledTimes(1)
})

const press = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document, { key, shiftKey })

test('is a modal dialog named after its label, holding the focus', () => {
  render(
    <Sheet
      open
      onClose={() => {}}
      label="Delete wallet"
    >
      <p>sheet content</p>
    </Sheet>,
  )
  const dialog = screen.getByRole('dialog', { name: 'Delete wallet' })
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  expect(dialog).toHaveFocus()
})

test('goes by a generic name without a label', () => {
  render(
    <Sheet
      open
      onClose={() => {}}
    >
      <p>sheet content</p>
    </Sheet>,
  )
  expect(screen.getByRole('dialog', { name: 'Bottom sheet' })).toBeVisible()
})

test('keeps the focus a field inside has taken', () => {
  render(
    <Sheet
      open
      onClose={() => {}}
    >
      <input
        aria-label="Password"
        autoFocus
      />
    </Sheet>,
  )
  expect(screen.getByLabelText('Password')).toHaveFocus()
})

test('closes on Escape with the latest handler, and ignores other keys', () => {
  const first = jest.fn()
  const latest = jest.fn()
  const { rerender } = render(
    <Sheet
      open
      onClose={first}
    >
      <p>sheet content</p>
    </Sheet>,
  )
  rerender(
    <Sheet
      open
      onClose={latest}
    >
      <p>sheet content</p>
    </Sheet>,
  )

  press('Enter')
  expect(latest).not.toHaveBeenCalled()
  press('Escape')
  expect(latest).toHaveBeenCalledTimes(1)
  expect(first).not.toHaveBeenCalled()
})

test('keeps Tab inside the sheet, both ways', () => {
  render(
    <Sheet
      open
      onClose={() => {}}
    >
      <button>First</button>
      <button disabled>Off</button>
      <button>Last</button>
    </Sheet>,
  )
  const first = screen.getByRole('button', { name: 'First' })
  const last = screen.getByRole('button', { name: 'Last' })

  press('Tab', true)
  expect(last).toHaveFocus()
  press('Tab')
  expect(first).toHaveFocus()
  press('Tab', true)
  expect(last).toHaveFocus()

  first.focus()
  press('Tab')
  expect(first).toHaveFocus()
})

test('keeps Tab on a sheet with nothing to focus', () => {
  render(
    <Sheet
      open
      onClose={() => {}}
    >
      <p>sheet content</p>
    </Sheet>,
  )
  const dialog = screen.getByRole('dialog')

  press('Tab')
  expect(dialog).toHaveFocus()
  press('Tab', true)
  expect(dialog).toHaveFocus()
})

test('gives the focus back to what opened it, and stops listening', () => {
  const onClose = jest.fn()
  const opener = document.createElement('button')
  document.body.appendChild(opener)
  opener.focus()
  const { rerender } = render(
    <Sheet
      open
      onClose={onClose}
    >
      <p>sheet content</p>
    </Sheet>,
  )
  expect(opener).not.toHaveFocus()

  rerender(
    <Sheet
      open={false}
      onClose={onClose}
    >
      <p>sheet content</p>
    </Sheet>,
  )
  expect(opener).toHaveFocus()
  press('Escape')
  expect(onClose).not.toHaveBeenCalled()
  opener.remove()
})
