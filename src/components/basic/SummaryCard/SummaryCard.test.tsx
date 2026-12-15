import { fireEvent, render, screen } from '@testing-library/react'

import SummaryCard from './SummaryCard'

const renderCard = () => {
  const onClick = jest.fn()
  render(
    <SummaryCard
      icon="stake"
      title="Staking"
      value="1,250 ML"
      caption="2 delegations"
      onClick={onClick}
      dataTestId="card"
    />,
  )
  return onClick
}

test('shows the title, the figure and what it is made of', () => {
  renderCard()

  const card = screen.getByTestId('card')
  expect(card).toHaveTextContent('Staking')
  expect(card).toHaveTextContent('1,250 ML')
  expect(card).toHaveTextContent('2 delegations')
  expect(card).toHaveAccessibleName('Staking: 1,250 ML, 2 delegations')
  expect(screen.getByTestId('icon-stake')).toBeInTheDocument()
  expect(screen.getByTestId('icon-chevron_r')).toBeInTheDocument()
})

test('opens its section', () => {
  const onClick = renderCard()

  fireEvent.click(screen.getByRole('button'))

  expect(onClick).toHaveBeenCalledTimes(1)
})
