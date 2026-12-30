import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, Download, FileArchive, KeyRound, Loader2, Lock, MapPinned, Pencil, Plus, Share2, Trash2 } from 'lucide-react'
import { getMediaBlob, useTree } from '../state/TreeContext'
import { createPack, passphraseStrength, type PackMedia } from '../lib/pack'
import { locatablePlaces } from '../lib/geocode'
import { privateCounts } from '../lib/privacy'
import { PrivateNotKnown } from '../components/PrivateNotKnown'
import { formatBytes, plural } from '../lib/text'
import { newTreeId, ownBackup, type TreeMeta } from '../lib/storage'
import { IMPORT_RULES } from '../lib/rmimport'
import { Badge, Button, ButtonLink, Card, PageHeader, Select, cx } from '../components/ui'

export function TreesPage() {
  const { trees, activeId, switchTree, removeTree, rename } = useTree()
  const navigate = useNavigate()
  const [editing, setEditing] = useState<string>()
  const [name, setName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string>()
  /** A removal under way cannot be called off any more */
  const [removing, setRemoving] = useState(false)

  return (
    <>
      <PageHeader
        title="Trees & sharing"
        subtitle="Trees saved on this device. Shared trees were opened with a passcode; your own were imported from a backup file."
        actions={
          <Button variant="primary" onClick={() => navigate('/import')}>
            <Plus size={15} /> Add a tree
          </Button>
        }
      />
      <div className="grid gap-3">
        {trees.map((t) => (
          <Card key={t.id} className={cx(t.id === activeId && '!border-accent/60')}>
            <div className="flex flex-wrap items-center gap-4">
              <div className={cx('rounded-xl p-2.5', t.source === 'published' ? 'bg-accent-soft text-accent-strong' : 'bg-teal/15 text-teal')}>
                {t.source === 'published' ? <Lock size={18} /> : <FileArchive size={18} />}
              </div>
              <div className="min-w-0 flex-1">
                {editing === t.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      await rename(t.id, name.trim() || t.name)
                      setEditing(undefined)
                    }}
                  >
                    <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="h-9 flex-1 rounded-lg border border-line bg-surface-2 px-3" />
                    <Button type="submit">
                      <Check size={15} />
                    </Button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t.name}</span>
                    {t.id === activeId && <Badge tone="accent">Open</Badge>}
                    <Badge>{t.source === 'published' ? 'Shared' : 'Imported here'}</Badge>
                  </div>
                )}
                <div className="text-sm text-muted">
                  {t.people.toLocaleString()} people · added {new Date(t.importedAt).toLocaleDateString()}
                  {t.rootsMagic ? ` · from RootsMagic ${t.rootsMagic}` : ''}
                </div>
                {ownBackup(t) && (t.importRules ?? 0) < IMPORT_RULES && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
                    <p className="min-w-[240px] flex-1">
                      Added before BetterTree read as much from a backup as it does now. To see the rest, add the backup again. It is listed as a second copy, which takes over your home person and what you reviewed here; places already found for the map stay found. Then remove this one.
                    </p>
                    <ButtonLink to="/import">
                      <Plus size={15} /> Add the backup again
                    </ButtonLink>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {t.id !== activeId && <Button onClick={() => switchTree(t.id)}>Open</Button>}
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditing(t.id)
                    setName(t.name)
                  }}
                  title="Rename on this device"
                >
                  <Pencil size={15} />
                </Button>
                {confirmDelete === t.id ? (
                  <>
                    <Button
                      disabled={removing}
                      onClick={async () => {
                        setRemoving(true)
                        try {
                          await removeTree(t.id)
                          setConfirmDelete(undefined)
                        } finally {
                          setRemoving(false)
                        }
                      }}
                    >
                      <Trash2 size={15} className="text-rose" /> Remove from this device
                    </Button>
                    <Button variant="ghost" disabled={removing} onClick={() => setConfirmDelete(undefined)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirmDelete(t.id)} title="Remove from this device">
                    <Trash2 size={15} />
                  </Button>
                )}
              </div>
            </div>
            {t.id === activeId && t.source === 'local' && <SharePanel meta={t} />}
          </Card>
        ))}
      </div>
    </>
  )
}

function SharePanel({ meta }: { meta: TreeMeta }) {
  const { tree, geo, coords, markShared } = useTree()
  const [open, setOpen] = useState(false)
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [progress, setProgress] = useState<{ msg: string; pct: number }>()
  const [done, setDone] = useState<{ name: string; size: number; media: PackMedia }>()
  const [media, setMedia] = useState<PackMedia>('full')
  const [error, setError] = useState<string>()
  const [includePrivate, setIncludePrivate] = useState(false)
  // What the owner marked private in RootsMagic, as "2 facts, 1 alternate name and part of 3 notes"
  const privateItems = useMemo(() => {
    if (!tree) return ''
    const { facts, names, notes } = privateCounts(tree)
    const parts = [facts && plural(facts, 'fact'), names && plural(names, 'alternate name'), notes && `part of ${plural(notes, 'note')}`].filter((part) => part !== 0)
    return new Intl.ListFormat('en-GB').format(parts)
  }, [tree])
  if (!tree) return null
  const mediaCount = Object.values(tree.media).filter((m) => m.blobKey).length
  const siteUrl = `${window.location.origin}${window.location.pathname}`
  // The key is made from the trimmed passcode, so strength and the repeat are judged on that too
  const pass = p1.trim()
  const strength = passphraseStrength(pass)
  const matches = pass === p2.trim()
  const places = locatablePlaces(tree).length
  const located = Object.values(coords).filter(Boolean).length

  const build = async () => {
    const id = newTreeId()
    // Bake this device's geocodes into the pack so visitors don't need to geocode
    const baked = structuredClone(tree)
    baked.sourceName = meta.name
    for (const pl of Object.values(baked.places)) {
      const g = geo.byPlace[pl.id]
      if (g !== undefined) pl.geo = g
    }
    setError(undefined)
    setProgress({ msg: 'Starting', pct: 0 })
    try {
      const zip = await createPack({
        id,
        tree: baked,
        passphrase: pass,
        getBlob: getMediaBlob,
        media,
        includePrivate,
        onProgress: (msg, pct) => setProgress({ msg, pct }),
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(zip)
      a.download = `bettertree-pack-${id}.zip`
      a.click()
      setDone({ name: a.download, size: zip.size, media })
      markShared()
      setP1('')
      setP2('')
      // Private items are a choice made for each pack, so the next one starts without them
      setIncludePrivate(false)
    } catch {
      // Most often the browser ran out of memory holding every full-size photo at once
      setError(media === 'full' ? 'The pack could not be created. With many photos it can be too large for this browser: try “Small previews only”.' : 'The pack could not be created. Try again.')
    } finally {
      setProgress(undefined)
    }
  }

  if (!open)
    return (
      <div className="mt-4 border-t border-line pt-4">
        <Button onClick={() => setOpen(true)}>
          <Share2 size={15} /> Create shareable pack
        </Button>
      </div>
    )

  return (
    <div className="mt-4 grid gap-5 border-t border-line pt-4 lg:grid-cols-2">
      <div>
        <h3 className="flex items-center gap-2 font-semibold">
          <KeyRound size={16} className="text-accent-strong" /> Encrypt with a passcode
        </h3>
        <p className="mt-1 text-sm text-muted">
          Everything in this tree, including living relatives and photos, is encrypted with AES-256 using a key derived from the passcode. Anyone with the passcode can view it, so share it only with family.
        </p>
        <PrivateNotKnown what="pack made" className="mt-3" />
        <input type="password" value={p1} onChange={(e) => setP1(e.target.value)} placeholder="Passcode, e.g. four random words" autoComplete="new-password" className="mt-4 h-11 w-full rounded-xl border border-line bg-surface-2 px-3" />
        <div className="mt-2 flex items-center gap-2 text-xs">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, strength.bits)}%`, background: strength.ok ? 'var(--teal)' : 'var(--rose)' }} />
          </div>
          <span className={strength.ok ? 'text-teal' : 'text-rose'}>{p1 ? strength.label : ''}</span>
        </div>
        <input type="password" value={p2} onChange={(e) => setP2(e.target.value)} placeholder="Repeat passcode" autoComplete="new-password" className="mt-3 h-11 w-full rounded-xl border border-line bg-surface-2 px-3" />
        {p2 && !matches && <div className="mt-1 text-xs text-rose">Passcodes don’t match.</div>}
        <p className="mt-2 text-xs text-muted">Anyone who gets the file can try passcodes against it, so a short PIN could be guessed. Use several random words (e.g. “maple river tuesday lantern”). Each tree needs a different passcode.</p>
        {mediaCount > 0 && (
          <label className="mt-4 block text-sm">
            <span className="font-medium">Photos and documents</span>
            <Select value={media} onChange={(e) => setMedia(e.target.value as PackMedia)} className="mt-1 w-full">
              <option value="full">Full size ({mediaCount.toLocaleString()} files): largest pack</option>
              <option value="previews">Small previews only: much smaller, easy to send</option>
              <option value="none">Leave them out: smallest</option>
            </Select>
            <span className="mt-1 block text-xs text-muted">
              {media === 'full'
                ? 'Best quality. The pack can be large, which matters if you send it as a file.'
                : media === 'previews'
                  ? 'Photos appear at reduced size. Documents such as PDFs are left out.'
                  : 'People, events, places and sources only.'}
            </span>
          </label>
        )}
        {privateItems && (
          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={includePrivate} onChange={(e) => setIncludePrivate(e.target.checked)} className="mt-1 accent-[var(--accent)]" />
            <span>
              <span className="font-medium">Include what is marked private in RootsMagic</span>
              <span className="mt-0.5 block text-xs text-muted first-letter:uppercase">
                {privateItems} {includePrivate ? 'will be in this pack, for everyone with the passcode to see.' : 'will be left out of this pack.'}
              </span>
            </span>
          </label>
        )}
        <div className="mt-4 flex items-center gap-3">
          <Button variant="primary" disabled={!strength.ok || !matches || !!progress} onClick={() => void build()}>
            {progress ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Create pack
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
        {error && (
          <div role="alert" className="mt-3 text-sm text-rose">
            {error}
          </div>
        )}
        {progress && (
          <div className="mt-3">
            <div className="mb-1 text-xs text-muted">{progress.msg}…</div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-teal" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>
        )}
      </div>
      <div className="space-y-3 text-sm">
        <div className="rounded-xl bg-surface-2 p-4">
          <div className="flex items-center gap-2 font-medium">
            <MapPinned size={15} className="text-teal" /> Map data
          </div>
          <p className="mt-1 text-muted">
            {located} of {places} places are located and will be included, so visitors see maps immediately.
            {located < places && ' Locate the rest on the Map page first for complete maps.'}
          </p>
        </div>
        {done && (
          <div className="rounded-xl border border-teal/40 bg-teal/10 p-4" role="status">
            <div className="font-medium text-teal">
              Pack created: {done.name} ({formatBytes(done.size)})
            </div>
            <p className="mt-1 text-muted">It is in your downloads. Nothing in it can be read without the passcode.</p>
            <h4 className="mt-3 font-medium">Simplest: send the file</h4>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
              <li>Send the zip to family, for example with Google Drive, Dropbox, iCloud or AirDrop.</li>
              <li>Send the passcode separately, for example by text or in person.</li>
              <li>
                They open <span className="break-all text-ink">{siteUrl}</span>, choose <b className="font-medium text-ink">Choose the pack file</b> under “Open a shared tree”, pick the zip and enter the passcode.
              </li>
            </ol>
            {done.media === 'full' && done.size > 50 * 1024 * 1024 && (
              <p className="mt-2 text-muted">This pack is large for a phone. Choosing “Small previews only” above makes a much smaller one.</p>
            )}
            <h4 className="mt-3 font-medium">Or publish it, so family only needs a link</h4>
            <p className="mt-1 text-muted">
              This needs a copy of the site that you control and a one-line command. See{' '}
              <a href="https://github.com/sm00thindian/BetterTree#sharing-with-family" target="_blank" rel="noreferrer" className="text-accent-strong hover:underline">
                Sharing with family
              </a>
              . Whoever runs the site publishes with <code className="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-ink">npm run deploy -- ~/Downloads/{done.name}</code>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
