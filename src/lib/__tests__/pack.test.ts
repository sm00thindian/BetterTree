import { describe, expect, it } from 'vitest'
import { gunzipSync, strFromU8, unzipSync } from 'fflate'
import { createPack, decrypt, deriveKey, encrypt, passphraseStrength, type PackManifest } from '../pack'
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

  it('rates passphrases', () => {
    expect(passphraseStrength('1234').ok).toBe(false)
    expect(passphraseStrength('maple river tuesday lantern').ok).toBe(true)
  })
})
