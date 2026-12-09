import { fireEvent, render, screen } from '@testing-library/react'
import DelegationCard, { CreatingDelegationCard } from './DelegationCard'

const card = {
  key: 'd1',
  status: 'active' as const,
  hidden: false,
  initials: '0V',
  title: 'tpool10vs8…4ckn',
  subtitle: 'tdelg1kgxt68tq…wpskju',
  amount: '1,000 ML',
  rewards: '+100 ML',
  apy: 'APY 9.6%',
  margin: 'Margin 10%',
  decommissioned: false,
}

const renderCard = (extra = {}) => {
  const handlers = { onOpen: jest.fn(), onAddStake: jest.fn() }
  render(
    <DelegationCard
      delegation={{ ...card, ...extra }}
      {...handlers}
    />,
  )
  return handlers
}

test('an active delegation opens its details', () => {
  const { onOpen } = renderCard()
  const button = screen.getByRole('button', {
    name: 'tpool10vs8…4ckn, 1,000 ML delegated, +100 ML earned, APY 9.6%, Margin 10%',
  })

  expect(button).toHaveTextContent('+100 ML')
  expect(
    screen.getAllByTestId('pool-tag').map((tag) => tag.textContent),
  ).toEqual(['Active', 'APY 9.6%', 'Margin 10%'])
  fireEvent.click(button)
  expect(onOpen).toHaveBeenCalledTimes(1)
})

test('names no rewards it cannot tell, and keeps hidden figures unread', () => {
  renderCard({ rewards: null })
  expect(
    screen.getByRole('button', {
      name: 'tpool10vs8…4ckn, 1,000 ML delegated, APY 9.6%, Margin 10%',
    }),
  ).toBeInTheDocument()
})

test('reads a hidden delegation without its amount', () => {
  renderCard({ hidden: true, amount: '••••••', rewards: '•••' })
  expect(
    screen.getByRole('button', {
      name: 'tpool10vs8…4ckn, amount hidden, APY 9.6%, Margin 10%',
    }),
  ).toBeInTheDocument()
})

test('an active delegation in a closed pool says so', () => {
  renderCard({ decommissioned: true })
  expect(screen.getAllByTestId('pool-tag')[0]).toHaveTextContent(
    'Decommissioned',
  )
  expect(screen.getAllByTestId('pool-tag')[0]).toHaveClass('warn')
})

test('a delegation made but empty offers its second step', () => {
  const { onAddStake, onOpen } = renderCard({ status: 'ready', rewards: null })

  expect(screen.getByText('Delegation created')).toBeInTheDocument()
  expect(screen.getByText('2 · Add stake')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /delegated/ })).toBeNull()
  fireEvent.click(screen.getByTestId('delegation-add-stake'))
  expect(onAddStake).toHaveBeenCalledTimes(1)
  expect(onOpen).not.toHaveBeenCalled()
})

test('an empty delegation in a closed pool offers nothing more', () => {
  renderCard({ status: 'ready', decommissioned: true })

  expect(screen.getByTestId('pool-tag')).toHaveTextContent('Decommissioned')
  expect(screen.queryByTestId('delegation-add-stake')).not.toBeInTheDocument()
})

test('a delegation on its way waits for its block', () => {
  render(
    <CreatingDelegationCard
      card={{
        key: 'tx1',
        initials: 'QQ',
        title: 'mpool1qq8x…4kd2',
        note: 'Waiting for block confirmation (~2 min).',
      }}
    />,
  )

  expect(screen.getByText('Creating delegation…')).toBeInTheDocument()
  expect(screen.getByTestId('creating-spinner')).toBeInTheDocument()
  expect(screen.getAllByTestId('pool-tag').map((tag) => tag.className)).toEqual(
    ['tag accent', 'tag dashed'],
  )
  expect(
    screen.getByText('Waiting for block confirmation (~2 min).'),
  ).toBeInTheDocument()
})
