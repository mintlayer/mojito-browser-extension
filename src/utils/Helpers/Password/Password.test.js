import {
  STRENGTH_LEVELS,
  passwordEntropyBits,
  passwordStrength,
  passwordStrengthLabel,
} from './Password'

test('scores an empty password as nothing at all', () => {
  expect(passwordStrength('')).toBe(0)
  expect(passwordEntropyBits('')).toBe(0)
  expect(passwordStrengthLabel('')).toBe('Password strength')
})

test.each([
  ['hunter2', 'Weak'],
  ['mojito12', 'Fair'],
  ['mojitowallets', 'Good'],
  ['correcthorsebattery', 'Strong'],
])('rates %p as %s', (password, expected) => {
  expect(passwordStrengthLabel(password)).toBe(`Password strength: ${expected}`)
})

test('never climbs past the segments the meter has', () => {
  expect(passwordStrength('x'.repeat(200))).toBe(STRENGTH_LEVELS)
})

test('counts a wider alphabet as more entropy at the same length', () => {
  expect(passwordEntropyBits('aaaaaaaa')).toBeLessThan(
    passwordEntropyBits('aaaaaaa!'),
  )
})
