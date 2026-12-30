import { useSyncExternalStore } from 'react'

// How far the lookup of places has come. It changes about once a second for as long as half an hour, so it is
// kept out of TreeContext: there each change would draw the open page again, which stutters on a large tree.

let progress = { done: 0, total: 0 }
const listeners = new Set<() => void>()

export function setLocatingProgress(done: number, total: number) {
  progress = { done, total }
  for (const tell of listeners) tell()
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

export const useLocatingProgress = () => useSyncExternalStore(subscribe, () => progress)
