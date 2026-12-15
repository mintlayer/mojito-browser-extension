import { LocalStorageService } from '@Storage'
import {
  applyAppearance,
  setAppearance,
  applyStoredAppearance,
  shownAppearance,
  getStoredAppearance,
  APPEARANCES,
  LOOKS,
} from './Appearance'

const root = document.documentElement

beforeEach(() => {
  localStorage.clear()
  root.removeAttribute('data-palette')
  root.removeAttribute('data-scheme')
})

test('each look sets the palette and scheme the tokens read', () => {
  applyAppearance('espresso')
  expect(root.getAttribute('data-palette')).toBe('brown')
  expect(root.getAttribute('data-scheme')).toBe('dark')
  applyAppearance('light')
  expect(root.hasAttribute('data-palette')).toBe(false)
  expect(root.getAttribute('data-scheme')).toBe('light')
})

test('a stored look is applied on start and shown', () => {
  setAppearance('cacao')
  root.removeAttribute('data-palette')
  root.removeAttribute('data-scheme')
  applyStoredAppearance()
  expect(root.getAttribute('data-palette')).toBe('brown')
  expect(root.getAttribute('data-scheme')).toBe('light')
  expect(shownAppearance()).toBe('cacao')
})

test('without a choice the system decides and nothing is set', () => {
  applyStoredAppearance()
  expect(root.hasAttribute('data-scheme')).toBe(false)
  expect(['light', 'dark']).toContain(shownAppearance())
})

test('an unknown stored value is ignored', () => {
  LocalStorageService.setItem('appearance', 'neon')
  expect(getStoredAppearance()).toBeNull()
})

test('an unknown look is neither stored nor applied', () => {
  applyAppearance('espresso')
  setAppearance('neon')
  expect(LocalStorageService.getItem('appearance')).toBeNull()
  expect(root.getAttribute('data-palette')).toBe('brown')
})

test('nothing stored leaves the current theme alone on start', () => {
  applyAppearance('espresso')
  applyStoredAppearance()
  expect(root.getAttribute('data-scheme')).toBe('dark')
})

test('lists the four looks with their palette, scheme and swatches', () => {
  expect(APPEARANCES).toEqual(['light', 'dark', 'cacao', 'espresso'])
  expect(LOOKS.light).toMatchObject({ palette: null, scheme: 'light' })
  expect(LOOKS.dark).toMatchObject({ palette: null, scheme: 'dark' })
  expect(LOOKS.cacao).toMatchObject({ palette: 'brown', scheme: 'light' })
  expect(LOOKS.espresso).toMatchObject({ palette: 'brown', scheme: 'dark' })
})

test('an unknown look clears the theme attributes', () => {
  applyAppearance('espresso')
  applyAppearance('neon')
  expect(root.hasAttribute('data-palette')).toBe(false)
  expect(root.hasAttribute('data-scheme')).toBe(false)
})

test('applies to a given root', () => {
  const other = document.createElement('div')
  applyAppearance('cacao', other)
  expect(other.getAttribute('data-palette')).toBe('brown')
  expect(root.hasAttribute('data-palette')).toBe(false)
})

test('a chosen look is stored and applied at once', () => {
  setAppearance('dark')
  expect(LocalStorageService.getItem('appearance')).toBe('dark')
  expect(root.getAttribute('data-scheme')).toBe('dark')
})

describe('without a stored look', () => {
  const originalMatchMedia = window.matchMedia

  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  test.each([
    [true, 'dark'],
    [false, 'light'],
  ])('a system that prefers dark=%s shows %s', (matches, shown) => {
    window.matchMedia = jest.fn(() => ({ matches }))
    expect(shownAppearance()).toBe(shown)
    expect(window.matchMedia).toHaveBeenCalledWith(
      '(prefers-color-scheme: dark)',
    )
  })

  test('a browser without matchMedia shows light', () => {
    window.matchMedia = undefined
    expect(shownAppearance()).toBe('light')
  })
})
