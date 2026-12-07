import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, ArrowRight, FileArchive, Globe2, KeyRound, Loader2, Lock, Sparkles, UploadCloud } from 'lucide-react'
import { useTree } from '../state/TreeContext'
import type { ImportMessage } from '../workers/import.worker'
import { newTreeId } from '../lib/storage'
import { Logo } from '../components/Logo'
import { Button, cx } from '../components/ui'

/** Landing page: unlock a shared tree with its passcode, or open your own backup locally. */
export function ImportPage() {
  const { tree, trees, refresh, unlock, switchTree } = useTree()
  const navigate = useNavigate()
  const [drag, setDrag] = useState(false)
  const [progress, setProgress] = useState<{ stage: string; pct: number }>()
  const [error, setError] = useState<string>()
  const [code, setCode] = useState('')
  const [unlocking, setUnlocking] = useState<string>()
  const [codeError, setCodeError] = useState<string>()

  const runImport = (file: File) => {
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
        await refresh(m.id)
        navigate('/')
      }
    }
    worker.postMessage({ file, id: newTreeId() })
  }

  const submitCode = async () => {
    if (!code.trim()) return
    setCodeError(undefined)
    setUnlocking('Checking passcode')
    try {
      const ok = await unlock(code.trim(), setUnlocking)
      if (ok) {
        setCode('')
        navigate('/')
      } else setCodeError('That passcode doesn’t open any tree on this site.')
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setUnlocking(undefined)
    }
  }

  return (
    <div className="aurora min-h-full overflow-y-auto">
      <div className="mx-auto flex max-w-5xl flex-col px-5 py-8 md:py-14">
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

        <h1 className="mt-10 max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight md:mt-14 md:text-6xl">
          Your family story, <span className="text-gradient">beautifully explored.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted md:text-lg">
          Explore interactive trees, migration maps, life stories in historical context, and a data-quality review. Invited family can open a shared tree with its passcode.
        </p>

        <div className="mt-8 grid gap-4 md:mt-10 md:grid-cols-2">
          <form
            className="card flex flex-col p-6"
            onSubmit={(e) => {
              e.preventDefault()
              void submitCode()
            }}
          >
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-accent-soft p-3 text-accent-strong">
                <KeyRound size={22} />
              </div>
              <div>
                <div className="text-lg font-semibold">Open a shared tree</div>
                <div className="text-sm text-muted">Enter the passcode you were invited with</div>
              </div>
            </div>
            <input
              type="password"
              autoComplete="current-password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Passcode"
              aria-label="Passcode"
              className="mt-5 h-12 rounded-xl border border-line bg-surface-2 px-4 text-base outline-none focus:border-accent"
            />
            {codeError && <div className="mt-2 text-sm text-rose">{codeError}</div>}
            <button
              type="submit"
              disabled={!!unlocking || !code.trim()}
              className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent font-medium text-white shadow-lg shadow-accent/20 transition hover:bg-accent-strong disabled:opacity-50"
            >
              {unlocking ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> {unlocking}…
                </>
              ) : (
                <>
                  Unlock <ArrowRight size={18} />
                </>
              )}
            </button>
            <p className="mt-3 text-xs text-muted">The tree is decrypted on this device. It stays here between visits until you remove it.</p>
          </form>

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
              if (f) runImport(f)
            }}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition',
              drag ? 'border-accent bg-accent-soft' : 'border-line bg-surface/60 hover:border-accent/60',
            )}
          >
            <input
              type="file"
              accept=".rmbackup,.rmtree,.zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) runImport(f)
                e.target.value = ''
              }}
            />
            {progress ? (
              <div className="w-full max-w-sm">
                <div className="mb-3 text-sm font-medium">{progress.stage}…</div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-gradient-to-r from-accent to-teal transition-all" style={{ width: `${progress.pct}%` }} />
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-2xl bg-teal/15 p-3 text-teal">
                  <UploadCloud size={26} />
                </div>
                <div className="mt-3 text-lg font-semibold">Open your own RootsMagic backup</div>
                <div className="mt-1 max-w-xs text-sm text-muted">Drop a .rmbackup here or tap to choose one. It’s processed on this device and never uploaded.</div>
              </>
            )}
          </label>
        </div>
        {error && <div className="mt-4 rounded-xl border border-critical/40 bg-critical/10 p-3 text-sm">{error}</div>}

        {trees.length > 0 && (
          <div className="mt-8">
            <div className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Trees on this device</div>
            <div className="flex flex-wrap gap-2">
              {trees.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    switchTree(t.id)
                    navigate('/')
                  }}
                  className="card flex items-center gap-3 px-4 py-3 text-left hover:border-accent/60"
                >
                  {t.source === 'published' ? <Lock size={16} className="text-accent-strong" /> : <FileArchive size={16} className="text-teal" />}
                  <div>
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-muted">{t.people.toLocaleString()} people</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { icon: Lock, title: 'Private by design', text: 'Shared trees are encrypted with AES-256. The site only ever stores scrambled files.' },
            { icon: Globe2, title: 'Free open data', text: 'OpenStreetMap, Wikipedia and Wikidata add maps and local history. Only place names and surnames are sent.' },
            { icon: Sparkles, title: 'Review & insight', text: 'Finds impossible dates, duplicates and gaps, and shows trends across generations.' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="card p-5">
              <Icon size={20} className="text-teal" />
              <div className="mt-3 font-semibold">{title}</div>
              <div className="mt-1 text-sm text-muted">{text}</div>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-muted">
          In RootsMagic, use <em>File → Backup</em> to create a .rmbackup file.
        </p>
      </div>
    </div>
  )
}
