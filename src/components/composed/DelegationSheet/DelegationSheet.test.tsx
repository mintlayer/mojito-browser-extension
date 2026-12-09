import { fireEvent, render, screen } from '@testing-library/react'
import DelegationSheet from './DelegationSheet'

const view = {
  initials: '0V',
  title: 'tpool10vs8jd9w…su4ckn',
  poolId: 'tpool10vs8jd9wfull',
  rows: [
    { label: 'Delegated', value: '1,000 ML' },
    { label: 'Rewards earned', value: '+100 ML', accent: true },
  ],
  decommissioned: false,
}

const renderSheet = (delegation: typeof view | null = view) => {
  const handlers = {
    onWithdraw: jest.fn(),
    onAddStake: jest.fn(),
    onClose: jest.fn(),
  }
  render(
    <DelegationSheet
      delegation={delegation}
      {...handlers}
    />,
  )
  return handlers
}

test('details the delegation and offers to withdraw or add', () => {
  const { onWithdraw, onAddStake } = renderSheet()

  expect(
    screen.getByRole('heading', { name: 'tpool10vs8jd9w…su4ckn' }),
  ).toBeInTheDocument()
  expect(screen.getByText('tpool10vs8jd9wfull')).toBeInTheDocument()
  expect(screen.getByText('+100 ML')).toHaveClass('accent')
  expect(screen.queryByTestId('pool-tag')).not.toBeInTheDocument()

  fireEvent.click(screen.getByTestId('delegation-withdraw'))
  fireEvent.click(screen.getByTestId('delegation-sheet-add-stake'))
  expect(onWithdraw).toHaveBeenCalledTimes(1)
  expect(onAddStake).toHaveBeenCalledTimes(1)
})

test('offers only to withdraw from a closed pool', () => {
  renderSheet({ ...view, decommissioned: true })

  expect(screen.getByTestId('pool-tag')).toHaveTextContent('Decommissioned')
  expect(
    screen.queryByTestId('delegation-sheet-add-stake'),
  ).not.toBeInTheDocument()
})

test('closes from its backdrop and stays shut without a delegation', () => {
  const { onClose } = renderSheet()
  fireEvent.click(document.querySelector('.backdrop') as Element)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('is shut without a delegation', () => {
  renderSheet(null)
  expect(screen.queryByTestId('delegation-sheet')).not.toBeInTheDocument()
})
