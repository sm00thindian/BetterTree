import { readPref, writePref } from './storage'

const MAX = 8

/** Profiles opened most recently in a tree, newest first. Kept in this browser only. */
export const readRecent = (treeId: string) => readPref<number[]>(`recent:${treeId}`, [])

export function addRecent(treeId: string, personId: number) {
  writePref(`recent:${treeId}`, [personId, ...readRecent(treeId).filter((id) => id !== personId)].slice(0, MAX))
}
