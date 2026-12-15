import { render, screen, fireEvent } from '@testing-library/react'
import ListRow from './ListRow'

test('lays out a holding and reports a press', () => {
  const onClick = jest.fn()
  render(
    <ListRow
      badge={<span>B</span>}
      title="Mintlayer"
      caption="2,154.3774 ML"
      amount="$5.82"
      meta="-3.57%"
      metaTone="down"
      onClick={onClick}
      dataTestId="row"
    />,
  )
  expect(screen.getByText('Mintlayer')).toBeInTheDocument()
  expect(screen.getByText('2,154.3774 ML')).toBeInTheDocument()
  expect(screen.getByText('-3.57%')).toHaveClass('down')
  fireEvent.click(screen.getByTestId('row'))
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('a disabled row ignores presses and draws no empty meta', () => {
  const onClick = jest.fn()
  const { container } = render(
    <ListRow
      badge={null}
      title="Bitcoin"
      caption="0.0000 BTC"
      amount="—"
      disabled
      onClick={onClick}
      dataTestId="row"
    />,
  )
  fireEvent.click(screen.getByTestId('row'))
  expect(onClick).not.toHaveBeenCalled()
  expect(container.querySelector('.meta')).toBeNull()
})

test('a row with an action is a button the keyboard can reach', () => {
  render(
    <ListRow
      badge={null}
      title="Mintlayer"
      caption="2,154.3774 ML"
      amount="$5.82"
      onClick={jest.fn()}
    />,
  )
  const row = screen.getByRole('button', { name: /Mintlayer/ })
  expect(row).toHaveAttribute('type', 'button')
  row.focus()
  expect(row).toHaveFocus()
})

test('a row without an action is not a button', () => {
  render(
    <ListRow
      badge={null}
      title="Mintlayer"
      caption="2,154.3774 ML"
      amount="$5.82"
    />,
  )
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
