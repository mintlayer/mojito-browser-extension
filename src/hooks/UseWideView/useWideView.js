import { useSyncExternalStore } from 'react'

const WIDE_VIEW = 'screen and (min-width: 901px)'

const mediaOf = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_VIEW) : null

const subscribe = (onChange) => {
  const media = mediaOf()
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

const isWide = () => mediaOf()?.matches ?? false

const useWideView = () => useSyncExternalStore(subscribe, isWide)

export default useWideView
