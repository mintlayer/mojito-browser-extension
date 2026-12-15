import { shorten } from './String'

test('keeps the head and tail of a long text around an ellipsis', () => {
  expect(shorten('tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf', 7, 4)).toBe(
    'tmt1q8k…u0cf',
  )
})

test('keeps a text whole while shortening would not save anything', () => {
  expect(shorten('abcdefghijkl', 7, 4)).toBe('abcdefghijkl')
  expect(shorten('abcdefghijklm', 7, 4)).toBe('abcdefg…jklm')
})
