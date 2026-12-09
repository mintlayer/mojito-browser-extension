import { renderHook } from '@testing-library/react'

import useDepsChanged from './useDepsChanged'

const track = (deps) => {
  const seen = []
  const view = renderHook(
    (props) => {
      const changed = useDepsChanged(props)
      seen.push(changed)
      return changed
    },
    { initialProps: deps },
  )
  return { seen, rerender: view.rerender }
}

test('reports no change on the first render', () => {
  const { seen } = track([1, 'a'])

  expect(seen).toEqual([false])
})

test('reports a change once, on the render that brings it', () => {
  const { seen, rerender } = track([1, 'a'])

  rerender([2, 'a'])
  expect(seen.slice(1)).toEqual([true, false])

  rerender([2, 'a'])
  expect(seen.at(-1)).toBe(false)
})

test('compares by identity, and counts a different length as a change', () => {
  const object = {}
  const { seen, rerender } = track([object])

  rerender([object])
  expect(seen.at(-1)).toBe(false)

  rerender([{}])
  expect(seen.slice(-2)).toEqual([true, false])

  rerender([object, 1])
  expect(seen.slice(-2)).toEqual([true, false])

  rerender([NaN])
  rerender([NaN])
  expect(seen.at(-1)).toBe(false)
})
