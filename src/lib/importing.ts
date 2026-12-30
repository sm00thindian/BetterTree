import type { Media, TreeData } from './model'

// What the two importers, rmimport.ts and gedcom.ts, share

/**
 * Raise this when `rmimport.ts` keeps something from the backup that it did not before, so a stored tree can be
 * told from one that has it. 2 is the first stamp there was, and the first to keep private and proof marks,
 * so a tree with no stamp has none of them (`knowsPrivate` in privacy.ts). 3 keeps shared facts, sort dates,
 * the owner's coordinates for a place, a citation's research note and comments, and FamilySearch links. 4 keeps
 * the kind of each alternate name, a picture filed under one, the web links of people and places, and which
 * RootsMagic wrote the file.
 */
export const IMPORT_RULES = 4
/** The same for `gedcom.ts`, which learns to read other things at other times */
export const GEDCOM_RULES = 1
/** Whether a stored tree was read by an importer that kept less than today's */
export const readByEarlier = (t: Pick<TreeData, 'importRules' | 'program'>) => (t.importRules ?? 0) < (t.program ? GEDCOM_RULES : IMPORT_RULES)

// A person's id in the FamilySearch Family Tree, such as "KWCJ-RN4"
export const FAMILYSEARCH_ID = /^[A-Z0-9]{4}-[A-Z0-9]{3,4}$/

/** File extension to MIME type for the media BetterTree can show. The image entries also decide what counts as a picture. */
const MEDIA_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  // JPEGs under the names Windows and some sites save them with
  jpe: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  htm: 'text/html',
  html: 'text/html',
  pdf: 'application/pdf',
}
export const mimeOf = (file: string): string | undefined => MEDIA_MIME[file.split('.').pop()!.toLowerCase()]
export const mediaKind = (file: string): Media['kind'] => (mimeOf(file)?.startsWith('image/') ? 'image' : 'document')
