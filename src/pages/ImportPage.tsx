import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, ArrowLeft, ArrowRight, ExternalLink, FileArchive, Globe2, KeyRound, Loader2, Lock, Sparkles, UploadCloud, X } from 'lucide-react'
import { useTree } from '../state/TreeContext'
import type { ImportMessage } from '../workers/import.worker'
import { carryPrefs, newTreeId, saveTree } from '../lib/storage'
import { NotAPackError, publishedIds } from '../lib/pack'
import { formatBytes } from '../lib/text'
import { installPlatform } from '../lib/install'
import { COUNTS_VISITS } from '../lib/visits'
import { Logo } from '../components/Logo'
import { Button, ProgressBar, cx } from '../components/ui'
import { FileInput } from '../components/FileInput'
import { FeedbackLink } from '../components/FeedbackLink'
import { InstallHint } from '../components/InstallHint'
import { useDocumentTitle } from '../components/useDocumentTitle'
import migrationDark from '../assets/landing/migration-dark.webp'
import migrationLight from '../assets/landing/migration-light.webp'
import patternsDark from '../assets/landing/patterns-dark.webp'
import patternsLight from '../assets/landing/patterns-light.webp'
import timelineDark from '../assets/landing/timeline-dark.webp'
import timelineLight from '../assets/landing/timeline-light.webp'

/** What the app shows of a family, in pictures of the sample family */
const SHOWCASE = [
  {
    title: 'Ask your family a question',
    text: 'Did the ones who moved furthest live longest? They can’t dodge it now.',
    dark: patternsDark,
    light: patternsLight,
    alt: 'A chart of lifespan against the distance each person moved, with a rising trend line',
  },
  {
    title: 'Follow where they went',
    text: 'Every move from parent to child, year by year. No forwarding address required.',
    dark: migrationDark,
    light: migrationLight,
    alt: 'A map with lines from Norway, Scotland and Ireland across the Atlantic to North America',
    credit: true,
  },
  {
    title: 'See whose lives overlapped',
    text: 'Your ancestors side by side, against the wars, epidemics and migrations they lived through. Puts your Monday in perspective.',
    dark: timelineDark,
    light: timelineLight,
    alt: 'Bars showing the lifetimes of ancestors, with shaded bands for historical events',
  },
]

/** The one thing to do next in the shared-tree card */
const mainButton = 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent font-medium text-on-accent shadow-lg shadow-accent/20 transition hover:bg-accent-strong disabled:opacity-50'

function WaitingForFile() {
  return (
    <div role="status" className="mt-3 flex max-w-sm items-start gap-2 text-left text-sm text-muted">
      <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-accent-strong" />
      <span>
        <b className="font-medium text-ink">Waiting for your file…</b> One kept in Google Drive or iCloud is downloaded to this device first, so a big file can take a few minutes. Keep this page open.
      </span>
    </div>
  )
}

function FileProgress({ pct }: { pct: number }) {
  return (
    <>
      <div className="flex items-center gap-3">
        <ProgressBar pct={pct} label="Opening the file" className="flex-1" />
        <span className="text-sm tabular-nums text-muted">{Math.round(pct)}%</span>
      </div>
      <p className="mt-2 text-sm text-muted">A big file, or one kept in Google Drive or iCloud, can take a few minutes. Keep this page open.</p>
    </>
  )
}

/** Landing page: open your own RootsMagic backup locally, or unlock a tree a relative shared with its passcode. */
export function ImportPage() {
  const { tree, trees, refresh, unlock, openPack, switchTree, theme } = useTree()
  const navigate = useNavigate()
  useDocumentTitle(tree ? 'Add a tree' : undefined)
  const [drag, setDrag] = useState(false)
  const [progress, setProgress] = useState<{ stage: string; pct: number }>()
  const [error, setError] = useState<string>()
  const [openingSample, setOpeningSample] = useState(false)
  const [code, setCode] = useState('')
  /** `pct` is known only for a file; a tree on the site just has a stage */
  const [unlocking, setUnlocking] = useState<{ stage: string; pct?: number }>()
  const [codeError, setCodeError] = useState<string>()
  /** A pack someone sent as a file, waiting for its passcode */
  const [packFile, setPackFile] = useState<File>()
  /** Which card's file picker is open, or still fetching what was picked */
  const [waiting, setWaiting] = useState<'pack' | 'backup'>()
  /** The site is known to have no shared trees, so a passcode on its own cannot open one */
  const [nonePublished, setNonePublished] = useState(false)
  /** The passcode field was used before any file was chosen, so it is not taken away again */
  const [codeFirst, setCodeFirst] = useState(false)
  const packInput = useRef<HTMLInputElement>(null)
  const codeInput = useRef<HTMLInputElement>(null)
  const desktop = installPlatform(navigator.userAgent, navigator.maxTouchPoints, false) === 'none'

  useEffect(() => {
    let alive = true
    void publishedIds().then((ids) => {
      if (alive) setNonePublished(ids?.length === 0)
    })
    return () => {
      alive = false
    }
  }, [])
  // The file comes first when it is the only way in. A passcode field already in use when that is learned stays put.
  const fileFirst = nonePublished && !packFile && !code && !codeFirst

  const choosePack = (file: File) => {
    setPackFile(file)
    setCodeError(undefined)
    setError(undefined)
  }
  // The passcode is what comes next, in a field that may only now be on the page
  useEffect(() => {
    if (packFile) codeInput.current?.focus()
  }, [packFile])

  const runImport = async (file: File) => {
    // A file dropped here ends the wait for a picker, whose message would cover what is said about this one
    setWaiting(undefined)
    if (!/\.(rmbackup|rmtree|rmgc|zip|ged|gedcom|gdz)$/i.test(file.name)) {
      setError('Choose a RootsMagic backup (.rmbackup) or a GEDCOM file (.ged).')
      return
    }
    // A shared pack dropped here belongs in the other card, where its passcode goes
    if (/^bettertree-pack-.*\.zip$/i.test(file.name)) {
      choosePack(file)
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
      } else if (m.type === 'pack') {
        // A shared pack under another name, which the worker could tell only by reading it
        worker.terminate()
        setProgress(undefined)
        choosePack(file)
      } else {
        worker.terminate()
        setProgress({ stage: `Imported ${m.people.toLocaleString()} people`, pct: 100 })
        // A backup added again takes over what was set up on the latest earlier copy of the same tree: the home
        // person, the findings reviewed, how pictures were filed. That copy stays until its owner removes it.
        try {
          if (m.earlier) carryPrefs(m.earlier, m.id)
        } catch {
          // With no room left for what was set up, the new tree still opens
        }
        await refresh(m.id)
        navigate('/')
      }
    }
    // The worker reports its own failures as messages. This is for when it never starts or stops without one,
    // for example when its script cannot be downloaded: without it the progress bar would stay forever.
    worker.onerror = (e) => {
      e.preventDefault()
      setError('The import stopped unexpectedly. Reload the page and try again.')
      setProgress(undefined)
      worker.terminate()
    }
    worker.postMessage({ file, id: newTreeId() })
  }

  /** Open the made-up family, so a visitor can look around before bringing a tree of their own. */
  const openSample = async () => {
    setOpeningSample(true)
    try {
      const { buildSampleTree, SAMPLE_TREE_NAME } = await import('../data/sampleTree')
      const sample = buildSampleTree()
      await saveTree(sample, 'local', SAMPLE_TREE_NAME)
      await refresh(sample.id)
      navigate('/')
    } catch {
      setError('The sample family could not be opened. Reload the page and try again.')
      setOpeningSample(false)
    }
  }

  const submitCode = async () => {
    if (!code.trim()) return
    setCodeError(undefined)
    const tell = (stage: string, pct?: number) => setUnlocking({ stage, pct })
    tell('Checking passcode')
    try {
      const ok = packFile ? await openPack(packFile, code.trim(), tell) : await unlock(code.trim(), tell)
      if (ok) {
        setCode('')
        setPackFile(undefined)
        navigate('/')
      } else setCodeError(packFile ? 'That passcode doesn’t open this file. Check it with the person who sent it.' : 'That passcode doesn’t open any tree on this site. If you were sent a file, choose the pack file too.')
    } catch (err) {
      setCodeError(err instanceof NotAPackError ? `${err.message} Ask for the bettertree-pack zip file.` : err instanceof Error ? err.message : 'Something went wrong.')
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
          Your ancestors crossed oceans. <span className="text-gradient">They shouldn’t be stuck behind a paywall.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted md:text-lg">
          See where they came from, how far they moved, how long they lived, and which patterns nobody mentioned at Thanksgiving. Open a tree from RootsMagic, Ancestry or any program that saves a GEDCOM file, or one a relative shared with you. Free and private. No account, no trial, no “unlock this ancestor.”
        </p>

        {/* Above the cards, so a newcomer on a phone meets it before the two ways to open a real tree */}
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button onClick={() => void openSample()} disabled={openingSample || !!progress}>
            {openingSample ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {openingSample ? 'Opening the sample family…' : 'Explore a sample family'}
          </Button>
          <span className="text-sm text-muted">No backup at hand? Look around first. Every person in it is made up.</span>
        </div>

        <InstallHint className="mt-6" />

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
                <div className="text-sm text-muted">{packFile ? 'Enter the passcode for the file you were sent' : fileFirst ? 'Choose the file you were sent, then enter its passcode' : 'Enter the passcode you were invited with'}</div>
              </div>
            </div>
            {!fileFirst && (
              <input
                ref={codeInput}
                type="password"
                autoComplete="current-password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onFocus={() => {
                  if (!packFile) setCodeFirst(true)
                }}
                placeholder="Passcode"
                aria-label="Passcode"
                className="mt-5 h-12 rounded-xl border border-line bg-surface-2 px-4 text-base"
              />
            )}
            {codeError && (
              <div role="alert" className="mt-2 text-sm text-rose">
                {codeError}
              </div>
            )}
            {/* Phone file pickers can grey out types they don't expect, so only desktops get the filter */}
            <FileInput ref={packInput} accept={desktop ? '.zip' : undefined} onWaiting={(on) => setWaiting(on ? 'pack' : undefined)} onFile={choosePack} />
            {packFile ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
                <FileArchive size={16} className="shrink-0 text-accent-strong" />
                <span className="min-w-0 flex-1 truncate" title={packFile.name}>
                  {packFile.name}
                </span>
                <span className="shrink-0 text-xs text-muted">{formatBytes(packFile.size)}</span>
                <button type="button" onClick={() => setPackFile(undefined)} disabled={!!unlocking} className="tap shrink-0 rounded-lg p-1 text-muted hover:bg-surface-3 hover:text-ink" aria-label="Remove file">
                  <X size={15} />
                </button>
              </div>
            ) : (
              !fileFirst && (
                <button type="button" onClick={() => packInput.current?.click()} className="tap mt-3 self-start text-sm text-accent-strong hover:underline">
                  Sent a file instead? Choose the pack file
                </button>
              )
            )}
            {waiting === 'pack' && <WaitingForFile />}
            {fileFirst ? (
              <>
                <button type="button" onClick={() => packInput.current?.click()} className={cx(mainButton, 'mt-5')}>
                  <FileArchive size={18} /> Choose the pack file
                </button>
                <p className="mt-3 text-sm text-muted">It is a zip file whose name starts with “bettertree-pack”. Only have a passcode? This site has no shared trees right now, so ask the person who invited you for the file.</p>
              </>
            ) : (
              <button type="submit" disabled={!!unlocking || !code.trim()} className={cx(mainButton, 'mt-4')}>
                {unlocking ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> {unlocking.stage}…
                  </>
                ) : (
                  <>
                    {packFile ? 'Open file' : 'Unlock'} <ArrowRight size={18} />
                  </>
                )}
              </button>
            )}
            {unlocking?.pct !== undefined && (
              <div className="mt-3">
                <FileProgress pct={unlocking.pct} />
              </div>
            )}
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
              if (f) void runImport(f)
            }}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition',
              drag ? 'border-accent bg-accent-soft' : 'border-line bg-surface/60 hover:border-accent/60',
            )}
          >
            {/* Phone file pickers can grey out extensions they don't know, so only desktops get the filter; the name is checked either way */}
            <FileInput accept={desktop ? '.rmbackup,.rmtree,.ged,.gedcom,.gdz,.zip' : undefined} onWaiting={(on) => setWaiting(on ? 'backup' : undefined)} onFile={(f) => void runImport(f)} />
            {progress ? (
              <div className="w-full max-w-sm">
                <div className="mb-3 text-sm font-medium">{progress.stage}…</div>
                <FileProgress pct={progress.pct} />
              </div>
            ) : (
              <>
                <div className="rounded-2xl bg-teal/15 p-3 text-teal">
                  <UploadCloud size={26} />
                </div>
                <div className="mt-3 text-lg font-semibold">Open your own tree</div>
                <div className="mt-1 max-w-xs text-sm text-muted">Drop a RootsMagic backup (.rmbackup) or a GEDCOM file (.ged) here, or tap to choose one. It’s read on this device and never uploaded.</div>
                {waiting === 'backup' ? (
                  <WaitingForFile />
                ) : error ? (
                  <div role="alert" className="mt-3 flex max-w-sm items-start gap-2 rounded-xl border border-critical/40 bg-critical/10 p-3 text-left text-sm">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-critical" />
                    <span>
                      {error} <span className="text-muted">Drop or choose another file to try again.</span>
                    </span>
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-muted">No account or sign-up. New to this? See the three steps below.</div>
                )}
              </>
            )}
          </label>
        </div>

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

        <section aria-labelledby="showcase-title" className="mt-12">
          <h2 id="showcase-title" className="font-display text-2xl font-semibold">Things your tree knows and hasn’t told you</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {SHOWCASE.map((s) => (
              <figure key={s.title} className="card overflow-hidden">
                <img src={theme === 'light' ? s.light : s.dark} alt={s.alt} width={880} height={550} loading="lazy" className="block h-auto w-full border-b border-line" />
                <figcaption className="p-5">
                  <div className="font-semibold">{s.title}</div>
                  <p className="mt-1 text-sm text-muted">{s.text}</p>
                  {s.credit && (
                    <p className="mt-2 text-xs text-muted">
                      Map ©{' '}
                      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:underline">
                        OpenStreetMap contributors
                      </a>
                    </p>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">The family in these pictures is made up. Yours is probably stranger.</p>
          <div className="card mt-4 p-5">
            <div className="font-semibold">Share it with people who don’t do genealogy</div>
            <p className="mt-1 text-sm text-muted">You could always send the GEDCOM file. They could always not open it. Send a tree they can explore instead, locked with a passcode you choose.</p>
          </div>
        </section>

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
        <section aria-labelledby="how-title" className="mt-10">
          <h2 id="how-title" className="font-display text-2xl font-semibold">Using your own tree</h2>
          <ol className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              {
                title: 'Save a copy of your tree',
                text: (
                  <>
                    <b className="font-medium text-ink">RootsMagic:</b> open the <b className="font-medium text-ink">File</b> page and choose <b className="font-medium text-ink">Backup</b>. Tick <b className="font-medium text-ink">Backup media files</b> to bring your photos and record images. RootsMagic saves one <span className="whitespace-nowrap">.rmbackup</span> file. Tested with RootsMagic 12. Versions 8 to 11 use the same file format and may work, with no guarantee. Version 7 and earlier are not supported.
                    <span className="mt-2 block">
                      <b className="font-medium text-ink">Ancestry:</b> open your tree’s settings and choose <b className="font-medium text-ink">Export tree</b>. You get a GEDCOM file, which has your people, facts and sources but not your photos.
                    </span>
                    <span className="mt-2 block">
                      <b className="font-medium text-ink">Anything else:</b> look for “Export GEDCOM”. A zip or .gdz that holds the pictures too also works.
                    </span>
                  </>
                ),
              },
              {
                title: 'Open it here',
                text: (
                  <>
                    Drop the file on the box above, or tap the box to choose it. On a phone or tablet, save the file to iCloud Drive, Google Drive or Dropbox first, then pick it from there. A <span className="whitespace-nowrap">.rmtree</span> database also works, without photos.
                  </>
                ),
              },
              {
                title: 'Explore, then share if you like',
                text: (
                  <>
                    Your tree stays in this browser until you remove it, and the original is never changed. To update it, save a new copy and add it here: it is listed as a second copy that takes over what you set up, places already found for the map stay found, and the earlier copy can then be removed. Sharing with family is optional: you make a passcode-encrypted file, send it, and they open it here.
                  </>
                ),
              },
            ].map((s, i) => (
              <li key={s.title} className="card flex gap-3 p-5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong" aria-hidden>
                  {i + 1}
                </span>
                <div>
                  <div className="font-semibold">{s.title}</div>
                  <p className="mt-1 text-sm text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className="mt-8 text-sm text-muted">
          BetterTree is free and open source, and is not affiliated with RootsMagic, Inc. or Ancestry.{' '}
          <a href="https://github.com/sm00thindian/BetterTree" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-strong hover:underline">
            Source code and help <ExternalLink size={12} />
          </a>{' '}
          ·{' '}
          <FeedbackLink page="Landing page" className="text-accent-strong hover:underline">
            Send feedback
          </FeedbackLink>{' '}
          ·{' '}
          <a href="./THIRD-PARTY-LICENSES.txt" target="_blank" rel="noreferrer" className="text-accent-strong hover:underline">
            Licenses
          </a>
        </p>
        {COUNTS_VISITS && (
          <p className="mt-2 text-sm text-muted">
            This site counts visits with{' '}
            <a href="https://www.goatcounter.com/help/privacy" target="_blank" rel="noreferrer" className="text-accent-strong hover:underline">
              GoatCounter
            </a>
            : the country (in some, such as the United States, also the state or region), language, browser and system, and which site linked here. It uses no cookies, and never sees your tree, your files or the pages you look at. Browsers that ask not to be tracked are not counted.
          </p>
        )}
      </div>
    </div>
  )
}
