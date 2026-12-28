import { describe, expect, it } from 'vitest'
import { gunzipSync, strFromU8, unzipSync } from 'fflate'
import { zipSync } from 'fflate'
import { NotAPackError, createPack, decrypt, deriveKey, encrypt, openPackFile, packIdsIn, passphraseStrength, sameFamilyTree, type PackManifest, type PackMedia } from '../pack'
import { TreeBuilder, yearDate } from './fixtures'

const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

describe('encrypted packs', () => {
  it('round-trips bytes with AES-GCM and rejects a wrong key', async () => {
    const salt = new Uint8Array(16)
    const k = await deriveKey('correct horse battery staple', salt, 1000)
    const wrong = await deriveKey('wrong passphrase entirely', salt, 1000)
    const ct = await encrypt(k, new TextEncoder().encode('hello'))
    expect(new TextDecoder().decode(await decrypt(k, ct))).toBe('hello')
    await expect(decrypt(wrong, ct)).rejects.toThrow()
  })

  it('builds a pack whose files reveal nothing and decrypt with the passphrase', async () => {
    const b = new TreeBuilder()
    b.person(1, 'Opal', 'Secretname', 'F', yearDate(1900))
    b.t.media[1] = { id: 1, file: 'opal.jpg', blobKey: 'ABC', thumbKey: 't_ABC', kind: 'image', caption: '', description: '', personIds: [1], links: [{ type: 'person', personId: 1 }], category: 'portrait' }
    const blobs: Record<string, Blob> = { ABC: new Blob([new Uint8Array([0xff, 0xd8, 1, 2, 3])]), t_ABC: new Blob([new Uint8Array([0xff, 0xd8, 9])]) }
    const zip = await createPack({ id: 'testid', tree: b.t, passphrase: 'maple river tuesday lantern', getBlob: async (k) => blobs[k] })
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()))
    expect(Object.keys(files).sort()).toEqual(['testid/m/1.bin', 'testid/manifest.json', 'testid/t/1.bin', 'testid/tree.bin'])
    const manifestText = strFromU8(files['testid/manifest.json'])
    expect(manifestText).not.toContain('Secretname')
    for (const f of Object.values(files)) expect(strFromU8(f, true)).not.toContain('Secretname')

    const m = JSON.parse(manifestText) as PackManifest
    const key = await deriveKey('maple river tuesday lantern', unb64(m.salt), m.iterations)
    const tree = JSON.parse(strFromU8(gunzipSync(await decrypt(key, files['testid/tree.bin']))))
    expect(tree.people[1].surname).toBe('Secretname')
    expect(tree.media[1]).toMatchObject({ blobKey: 'm/1', thumbKey: 't/1' })
    expect(Array.from(await decrypt(key, files['testid/m/1.bin']))).toEqual([0xff, 0xd8, 1, 2, 3])
  }, 20000)

  it('leaves what is marked private out of a pack unless the owner includes it', async () => {
    const b = new TreeBuilder()
    b.person(1, 'Opal', 'Secretname', 'F', yearDate(1900))
    const divorce = b.event(1, 'Divorce', yearDate(1930))
    b.t.events[divorce].private = true
    b.t.people[1].privateNames = ['Opal Hidden']
    b.t.people[1].note = 'A teacher. {Never to be told.}'
    b.t.media[1] = { id: 1, file: 'decree.jpg', blobKey: 'ABC', thumbKey: 't_ABC', kind: 'image', caption: '', description: '', personIds: [1], links: [{ type: 'event', eventId: divorce }], category: 'record' }
    const blobs: Record<string, Blob> = { ABC: new Blob([new Uint8Array([0xff, 0xd8, 1])]), t_ABC: new Blob([new Uint8Array([0xff, 0xd8, 9])]) }
    const unpack = async (includePrivate?: boolean) => {
      const zip = await createPack({ id: 'testid', tree: b.t, passphrase: 'maple river tuesday lantern', getBlob: async (k) => blobs[k], includePrivate })
      const files = unzipSync(new Uint8Array(await zip.arrayBuffer()))
      const m = JSON.parse(strFromU8(files['testid/manifest.json'])) as PackManifest
      const key = await deriveKey('maple river tuesday lantern', unb64(m.salt), m.iterations)
      return { names: Object.keys(files).sort(), tree: JSON.parse(strFromU8(gunzipSync(await decrypt(key, files['testid/tree.bin'])))) }
    }
    const pub = await unpack()
    expect(Object.values<{ type: string }>(pub.tree.events).map((e) => e.type)).toEqual(['Birth'])
    expect(pub.tree.people[1]).toMatchObject({ note: 'A teacher.', mediaIds: [] })
    expect(pub.tree.people[1].privateNames).toBeUndefined()
    // The picture of the private fact is not in the pack at all, not even encrypted
    expect(pub.names).toEqual(['testid/manifest.json', 'testid/tree.bin'])

    const all = await unpack(true)
    expect(Object.values<{ type: string }>(all.tree.events).map((e) => e.type)).toEqual(['Birth', 'Divorce'])
    expect(all.tree.people[1]).toMatchObject({ note: 'A teacher. {Never to be told.}', privateNames: ['Opal Hidden'] })
    expect(all.names).toEqual(['testid/m/1.bin', 'testid/manifest.json', 'testid/t/1.bin', 'testid/tree.bin'])
  }, 20000)

  const PASS = 'maple river tuesday lantern'
  const JPEG = [0xff, 0xd8, 1, 2, 3]
  const THUMB = [0xff, 0xd8, 9]
  const PDF = [0x25, 0x50, 7, 7]
  async function samplePack(media?: PackMedia) {
    const b = new TreeBuilder()
    b.person(1, 'Opal', 'Secretname', 'F', yearDate(1900))
    b.t.media[1] = { id: 1, file: 'opal.jpg', blobKey: 'ABC', thumbKey: 't_ABC', kind: 'image', caption: '', description: '', personIds: [1], links: [{ type: 'person', personId: 1 }], category: 'portrait' }
    b.t.media[2] = { id: 2, file: 'will.pdf', blobKey: 'DOC', kind: 'document', caption: '', description: '', personIds: [1], links: [{ type: 'person', personId: 1 }], category: 'document' }
    const blobs: Record<string, Blob> = { ABC: new Blob([new Uint8Array(JPEG)]), t_ABC: new Blob([new Uint8Array(THUMB)]), DOC: new Blob([new Uint8Array(PDF)]) }
    const zip = await createPack({ id: 'testid', tree: b.t, passphrase: PASS, getBlob: async (k) => blobs[k], media })
    return new Uint8Array(await zip.arrayBuffer())
  }
  async function open(zip: Uint8Array, passphrase = PASS) {
    const saved: Record<string, { type: string; bytes: number[] }> = {}
    const hit = await openPackFile(zip, passphrase, async (treeId, entries) => {
      for (const [k, blob] of entries) saved[`${treeId}/${k}`] = { type: blob.type, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) }
    })
    return { hit, saved }
  }

  it('opens a pack sent as a file and stores its media under the keys the tree uses', async () => {
    const zip = await samplePack()
    expect(packIdsIn(zip)).toEqual(['testid'])
    const { hit, saved } = await open(zip)
    expect(hit?.id).toBe('testid')
    expect(hit?.tree.people[1].surname).toBe('Secretname')
    expect(hit?.tree.media[1]).toMatchObject({ blobKey: 'm/1', thumbKey: 't/1' })
    expect(saved).toEqual({
      'testid/m/1': { type: 'image/jpeg', bytes: JPEG },
      'testid/t/1': { type: 'image/jpeg', bytes: THUMB },
      'testid/m/2': { type: 'application/pdf', bytes: PDF },
    })
  }, 20000)

  it('gives nothing back for a wrong passcode and stores nothing', async () => {
    const { hit, saved } = await open(await samplePack(), 'not the right passcode at all')
    expect(hit).toBeUndefined()
    expect(saved).toEqual({})
  }, 20000)

  it('refuses a zip that is not a pack', async () => {
    const other = zipSync({ 'family.rmtree': new Uint8Array([1, 2, 3]), 'media/x.jpg': new Uint8Array([4]) })
    expect(packIdsIn(other)).toEqual([])
    expect(packIdsIn(new Uint8Array([1, 2, 3]))).toEqual([])
    await expect(open(other)).rejects.toBeInstanceOf(NotAPackError)
  })

  it('keeps only previews when asked, and lets the preview stand in for the photo', async () => {
    const { hit, saved } = await open(await samplePack('previews'))
    expect(Object.keys(saved)).toEqual(['testid/t/1'])
    expect(hit?.tree.media[1]).toMatchObject({ blobKey: 't/1', thumbKey: 't/1' })
    // A document has no preview, so it is left out
    expect(hit?.tree.media[2].blobKey).toBeUndefined()
  }, 20000)

  it('leaves all media out when asked', async () => {
    const { hit, saved } = await open(await samplePack('none'))
    expect(saved).toEqual({})
    expect(hit?.tree.media[1].blobKey).toBeUndefined()
    expect(hit?.tree.media[1].thumbKey).toBeUndefined()
    expect(hit?.tree.people[1].surname).toBe('Secretname')
  }, 20000)

  it('rates passphrases', () => {
    expect(passphraseStrength('1234').ok).toBe(false)
    expect(passphraseStrength('maple river tuesday lantern').ok).toBe(true)
  })
})

describe('sameFamilyTree', () => {
  const family = (root: number | undefined, given = 'Ada', surname = 'Fenn') => {
    const b = new TreeBuilder().person(1, given, surname, 'F', yearDate(1900)).person(2, 'Hugh', 'Fenn', 'M', yearDate(1870))
    b.t.rootPersonId = root
    return b.t
  }

  it('knows an updated copy of a tree by the person at its root', () => {
    const earlier = family(1)
    const updated = family(1)
    updated.people[3] = { ...updated.people[2], id: 3, given: 'Ines' }
    expect(sameFamilyTree(earlier, updated)).toBe(true)
  })

  it('does not take two files begun with the same person for one tree', () => {
    const one = family(1)
    const other = family(1)
    for (let id = 3; id <= 12; id++) {
      one.people[id] = { ...one.people[2], id, given: `Fenn${id}` }
      other.people[id] = { ...other.people[2], id, given: `Marsh${id}` }
    }
    expect(sameFamilyTree(one, other)).toBe(false)
    // A few people renamed or removed since the earlier copy do not make it another tree
    const updated = structuredClone(one)
    updated.people[3].given = 'Renamed'
    delete updated.people[4]
    expect(sameFamilyTree(one, updated)).toBe(true)
  })

  it('does not take another family, or a tree with no root person, for the same one', () => {
    expect(sameFamilyTree(family(1), family(2))).toBe(false)
    expect(sameFamilyTree(family(1), family(1, 'Ada', 'Marsh'))).toBe(false)
    expect(sameFamilyTree(family(1), family(1, 'Olive'))).toBe(false)
    expect(sameFamilyTree(family(undefined), family(undefined))).toBe(false)
  })
})
