import { render, screen, fireEvent } from '@testing-library/react'
import TabSwitch from './TabSwitch'

const options = [
  { id: 'assets', label: 'Assets' },
  { id: 'activity', label: 'Activity' },
]

test('marks the selected tab and reports a switch', () => {
  const onSelect = jest.fn()
  render(
    <TabSwitch
      options={options}
      selected="assets"
      onSelect={onSelect}
    />,
  )
  expect(screen.getByRole('tab', { name: 'Assets' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))
  expect(onSelect).toHaveBeenCalledWith('activity')
})
