import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FileText, X } from 'lucide-react'
import { useLoadedTree, useMediaUrl } from '../state/TreeContext'
import { Empty, PageHeader, PersonChip, Segmented } from '../components/ui'
import type { Media } from '../lib/model'

export function MediaPage() {
  const { tree, isHidden } = useLoadedTree()
  const [filter, setFilter] = useState<'all' | 'linked' | 'unlinked'>('all')
  const [open, setOpen] = useState<Media>()
  const items = useMemo(
    () =>
      Object.values(tree.media)
        .filter((m) => m.blobKey)
        .filter((m) => !m.personIds.some((id) => isHidden(tree.people[id])))
        .filter((m) => (filter === 'linked' ? m.personIds.length : filter === 'unlinked' ? !m.personIds.length : true)),
    [tree, filter, isHidden],
  )
  return (
    <>
      <PageHeader
        title="Media"
        subtitle={`${items.length} photos and documents from the backup`}
        actions={
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'linked', label: 'Linked to people' },
              { value: 'unlinked', label: 'Unlinked' },
            ]}
          />
        }
      />
      {items.length ? (
        <div className="columns-2 gap-4 sm:columns-3 lg:columns-4 xl:columns-5">
          {items.map((m) => (
            <Tile key={m.id} m={m} onOpen={() => setOpen(m)} />
          ))}
        </div>
      ) : (
        <Empty>No media in this backup. Import a full .rmbackup (not a bare .rmtree) to include photos.</Empty>
      )}
      {open && <Lightbox m={open} onClose={() => setOpen(undefined)} />}
    </>
  )
}

function Tile({ m, onOpen }: { m: Media; onOpen: () => void }) {
  const url = useMediaUrl(m.blobKey)
  const { tree, displayName } = useLoadedTree()
  return (
    <button onClick={onOpen} className="group mb-4 block w-full break-inside-avoid overflow-hidden rounded-2xl border border-line bg-surface text-left">
      {m.kind === 'image' ? (
        url ? <img src={url} alt={m.caption} loading="lazy" className="w-full transition group-hover:scale-[1.03]" /> : <div className="aspect-square animate-pulse bg-surface-2" />
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-surface-2 text-muted">
          <FileText size={32} />
        </div>
      )}
      <div className="p-2.5 text-xs">
        <div className="truncate font-medium">{m.caption || m.file}</div>
        <div className="truncate text-muted">{m.personIds.map((id) => displayName(tree.people[id])).join(', ') || 'Not linked'}</div>
      </div>
    </button>
  )
}

function Lightbox({ m, onClose }: { m: Media; onClose: () => void }) {
  const url = useMediaUrl(m.blobKey)
  const { tree } = useLoadedTree()
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur" onClick={onClose}>
      <div className="card flex max-h-full w-full max-w-5xl flex-col overflow-hidden md:flex-row" onClick={(e) => e.stopPropagation()}>
        <div className="flex min-h-0 flex-1 items-center justify-center bg-black">
          {m.kind === 'image' && url ? (
            <img src={url} alt={m.caption} className="max-h-[80vh] object-contain" />
          ) : url ? (
            <iframe src={url} sandbox="" title={m.caption} className="h-[80vh] w-full bg-white" />
          ) : null}
        </div>
        <div className="w-full shrink-0 p-5 md:w-72">
          <div className="flex justify-between gap-2">
            <h3 className="font-semibold">{m.caption || m.file}</h3>
            <button onClick={onClose} aria-label="Close" className="text-muted hover:text-ink">
              <X size={18} />
            </button>
          </div>
          {m.date?.display && <div className="text-sm text-muted">{m.date.display}</div>}
          {m.description && <p className="mt-2 text-sm">{m.description}</p>}
          <div className="mt-4 text-xs font-medium uppercase tracking-wider text-muted">People</div>
          {m.personIds.map((id) => (
            <PersonChip key={id} person={tree.people[id]} size={30} />
          ))}
          {url && (
            <Link to="#" onClick={(e) => { e.preventDefault(); window.open(url, '_blank') }} className="mt-4 inline-block text-sm text-accent-strong hover:underline">
              Open full size
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
