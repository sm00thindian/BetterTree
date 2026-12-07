import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, FileArchive, Globe2, Lock, Sparkles, Trash2, UploadCloud } from 'lucide-react'
import { useTree } from '../state/TreeContext'
import type { ImportMessage } from '../workers/import.worker'
import { Logo } from '../components/Logo'
import { Button, cx } from '../components/ui'

export function ImportPage() {
  const { tree, reload, reset } = useTree()
  const navigate = useNavigate()
  const [drag, setDrag] = useState(false)
  const [progress, setProgress] = useState<{ stage: string; pct: number }>()
  const [error, setError] = useState<string>()
  const inputRef = useRef<HTMLInputElement>(null)

  const run = (file: File) => {
    if (!/\.(rmbackup|rmtree|rmgc|zip)$/i.test(file.name)) {
      setError('Choose a RootsMagic backup (.rmbackup) or database (.rmtree) file.')
      return
    }
    setError(undefined)
    setProgress({ stage: 'Starting', pct: 0 })
    const worker = new Worker(new URL('../workers/import.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = async (e: MessageEvent<ImportMessage>) => {
      const m = e.data
      if (m.type === 'progress') setProgress({ stage: m.stage, pct: m.pct })
      else if (m.type === 'error') {
        setError(m.message)
        setProgress(undefined)
        worker.terminate()
      } else {
        worker.terminate()
        setProgress({ stage: `Imported ${m.people.toLocaleString()} people`, pct: 100 })
        await reload()
        navigate('/')
      }
    }
    worker.postMessage(file)
  }

  return (
    <div className="aurora min-h-full overflow-y-auto">
      <div className="mx-auto flex max-w-5xl flex-col px-6 py-10 md:py-16">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo size={36} />
            <span className="font-display text-2xl font-semibold">BetterTree</span>
          </div>
          {tree && (
            <Button variant="ghost" onClick={() => navigate('/')}>
              <ArrowLeft size={16} /> Back to tree
            </Button>
          )}
        </div>

        <h1 className="mt-14 max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight md:text-6xl">
          Your family story, <span className="text-gradient">beautifully explored.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Drop in a RootsMagic backup to explore interactive trees, migration maps, historical context, and a data-quality review.
          Nothing is uploaded: your tree stays in this browser.
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            const f = e.dataTransfer.files[0]
            if (f) run(f)
          }}
          className={cx(
            'mt-10 flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-12 text-center transition',
            drag ? 'border-accent bg-accent-soft' : 'border-line bg-surface/60 hover:border-accent/60',
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".rmbackup,.rmtree,.zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) run(f)
              e.target.value = ''
            }}
          />
          {progress ? (
            <div className="w-full max-w-md">
              <div className="mb-3 text-sm font-medium">{progress.stage}…</div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-gradient-to-r from-accent to-teal transition-all" style={{ width: `${progress.pct}%` }} />
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-accent-soft p-4 text-accent-strong">
                <UploadCloud size={32} />
              </div>
              <div className="mt-4 text-lg font-semibold">Drop your .rmbackup here</div>
              <div className="mt-1 text-sm text-muted">or click to browse. A bare .rmtree database also works (without photos).</div>
            </>
          )}
        </label>
        {error && <div className="mt-4 rounded-xl border border-critical/40 bg-critical/10 p-3 text-sm">{error}</div>}

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            { icon: Lock, title: 'Private by design', text: 'Parsing runs in a Web Worker and data is stored in IndexedDB on this device.' },
            { icon: Globe2, title: 'Free open data', text: 'Optional OpenStreetMap geocoding and Wikipedia context. Only place names and surnames are sent.' },
            { icon: Sparkles, title: 'Review & insight', text: 'Finds impossible dates, duplicates and gaps, and shows trends across generations.' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="card p-5">
              <Icon size={20} className="text-teal" />
              <div className="mt-3 font-semibold">{title}</div>
              <div className="mt-1 text-sm text-muted">{text}</div>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3 text-sm text-muted">
          <FileArchive size={16} />
          In RootsMagic: <em>File → Backup</em> creates the .rmbackup file.
          {tree && (
            <button
              className="ml-auto inline-flex items-center gap-1.5 text-rose hover:underline"
              onClick={async () => {
                await reset()
              }}
            >
              <Trash2 size={14} /> Remove imported tree from this browser
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
