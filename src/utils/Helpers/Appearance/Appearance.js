import { LocalStorageService } from '@Storage'

// The four looks of the Mojito Mobile Wallet v2, set on <html> through the
// data-palette / data-scheme attributes mojito-tokens.css reads. With no
// choice stored the wallet follows the system's light or dark setting.

const STORAGE_KEY = 'appearance'

const LOOKS = {
  light: {
    label: 'Light',
    description: 'Mint on white',
    palette: null,
    scheme: 'light',
    page: '#FFFFFF',
    accent: '#1EBB81',
  },
  dark: {
    label: 'Dark',
    description: 'Mint on charcoal',
    palette: null,
    scheme: 'dark',
    page: '#0B1119',
    accent: '#3DD598',
  },
  cacao: {
    label: 'Cacao',
    description: 'Warm light brown',
    palette: 'brown',
    scheme: 'light',
    page: '#FBF1E3',
    accent: '#A25E27',
  },
  espresso: {
    label: 'Espresso',
    description: 'Deep brown, amber accent',
    palette: 'brown',
    scheme: 'dark',
    page: '#0F0B08',
    accent: '#E8A254',
  },
}

const APPEARANCES = Object.keys(LOOKS)

const getStoredAppearance = () => {
  const stored = LocalStorageService.getItem(STORAGE_KEY)
  return APPEARANCES.includes(stored) ? stored : null
}

const applyAppearance = (appearance, root = document.documentElement) => {
  const look = LOOKS[appearance]
  if (!look) {
    root.removeAttribute('data-palette')
    root.removeAttribute('data-scheme')
    return
  }
  if (look.palette) {
    root.setAttribute('data-palette', look.palette)
  } else {
    root.removeAttribute('data-palette')
  }
  root.setAttribute('data-scheme', look.scheme)
}

const setAppearance = (appearance) => {
  if (!LOOKS[appearance]) return
  LocalStorageService.setItem(STORAGE_KEY, appearance)
  applyAppearance(appearance)
}

const applyStoredAppearance = () => {
  const stored = getStoredAppearance()
  if (stored) applyAppearance(stored)
}

const systemPrefersDark = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches

const shownAppearance = () =>
  getStoredAppearance() ?? (systemPrefersDark() ? 'dark' : 'light')

export {
  LOOKS,
  APPEARANCES,
  getStoredAppearance,
  applyAppearance,
  setAppearance,
  applyStoredAppearance,
  shownAppearance,
}
