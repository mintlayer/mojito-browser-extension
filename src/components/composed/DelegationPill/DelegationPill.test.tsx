import { render, screen } from '@testing-library/react'

import DelegationPill from './DelegationPill'

const POOL_ID =
  'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn'
const DELEGATION_ID =
  'tdelg1jzgup986mh3x9n5024svm4wtuf2qp5vedlgy5632wah0pjffwhpqgsvmuq'

test('names the pool a delegation backs, with its mark', () => {
  render(
    <DelegationPill
      poolId={POOL_ID}
      delegationId={DELEGATION_ID}
      dataTestId="stake-target"
    />,
  )

  const pill = screen.getByTestId('stake-target')
  expect(pill).toHaveTextContent('tpool10vs8…4ckn')
  expect(pill.children).toHaveLength(2)
})

test('names the delegation itself while its pool is not known', () => {
  render(
    <DelegationPill
      delegationId={DELEGATION_ID}
      dataTestId="withdraw-source"
    />,
  )

  const pill = screen.getByTestId('withdraw-source')
  expect(pill).toHaveTextContent('tdelg1jzgu…vmuq')
  expect(pill.children).toHaveLength(1)
})
