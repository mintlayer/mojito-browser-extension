import { render } from '@testing-library/react'
import QrCode from './QrCode'

test('renders a qr svg for the given value', () => {
  const { container, getByTestId } = render(
    <QrCode
      value="bc1qtest"
      size={100}
    />,
  )

  expect(getByTestId('qr-code')).toBeInTheDocument()
  expect(container.querySelector('svg')).toBeInTheDocument()
})

test('draws a code of the default size on a white card', () => {
  const { container, getByTestId } = render(<QrCode value="mtc1qtest" />)

  expect(getByTestId('qr-code')).toHaveClass('tile')
  expect(container.querySelector('svg')).toHaveAttribute('height', '168')
})
