const STRENGTH_LEVELS = 4

const ALPHABETS = [
  { pattern: /[a-z]/, size: 26 },
  { pattern: /[A-Z]/, size: 26 },
  { pattern: /[0-9]/, size: 10 },
  { pattern: /[^a-zA-Z0-9]/, size: 33 },
]

const THRESHOLDS = [40, 60, 80]

const LABELS = ['Weak', 'Fair', 'Good', 'Strong']

const passwordEntropyBits = (password) => {
  const alphabet = ALPHABETS.reduce(
    (sum, { pattern, size }) => (pattern.test(password) ? sum + size : sum),
    0,
  )
  return alphabet === 0 ? 0 : password.length * Math.log2(alphabet)
}

const passwordStrength = (password) => {
  if (!password) return 0
  const bits = passwordEntropyBits(password)
  return THRESHOLDS.filter((threshold) => bits >= threshold).length + 1
}

const passwordStrengthLabel = (password) => {
  const strength = passwordStrength(password)
  return strength === 0
    ? 'Password strength'
    : `Password strength: ${LABELS[strength - 1]}`
}

export {
  STRENGTH_LEVELS,
  passwordEntropyBits,
  passwordStrength,
  passwordStrengthLabel,
}
