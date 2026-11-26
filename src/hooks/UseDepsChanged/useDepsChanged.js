import { useState } from 'react'

const sameDeps = (prevDeps, deps) =>
  prevDeps.length === deps.length &&
  prevDeps.every((dep, index) => Object.is(dep, deps[index]))

const useDepsChanged = (deps, { onMount = false } = {}) => {
  const [prevDeps, setPrevDeps] = useState(onMount ? null : deps)
  const changed = prevDeps === null || !sameDeps(prevDeps, deps)
  if (changed) setPrevDeps(deps)
  return changed
}

export default useDepsChanged
