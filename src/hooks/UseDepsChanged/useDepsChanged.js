import { useState } from 'react'

const sameDeps = (prevDeps, deps) =>
  prevDeps.length === deps.length &&
  prevDeps.every((dep, index) => Object.is(dep, deps[index]))

const useDepsChanged = (deps) => {
  const [prevDeps, setPrevDeps] = useState(deps)
  const changed = !sameDeps(prevDeps, deps)
  if (changed) setPrevDeps(deps)
  return changed
}

export default useDepsChanged
