#!/usr/bin/env node
// Publish BetterTree + encrypted tree packs to GitHub Pages (gh-pages branch).
//
//   npm run deploy                          rebuild & publish with the packs already in published/
//   npm run deploy -- pack.zip [more.zip]   add/replace packs, then publish
//   npm run deploy -- --remove <id>         remove a published tree, then publish
//   npm run deploy -- --list                show published tree ids
//   npm run deploy -- --dry-run …           build dist/ but don't push
//
// Packs are created in the app (Trees → Create shareable pack). They contain only
// AES-256-GCM-encrypted data. Packs live in published/ (git-ignored) and are
// pushed only to the gh-pages branch as a single force-pushed commit, so
// replaced or removed trees don't linger in history.

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const treesDir = join(root, 'published', 'trees')
const PACK_ID = '[a-z0-9]{6,32}'
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const run = (cmd, a, opts = {}) => execFileSync(cmd, a, { stdio: 'inherit', cwd: root, ...opts })
const out = (cmd, a, opts = {}) => execFileSync(cmd, a, { cwd: root, encoding: 'utf8', ...opts }).trim()

mkdirSync(treesDir, { recursive: true })
const ids = () => readdirSync(treesDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()

if (args.includes('--list')) {
  console.log(ids().join('\n') || '(no published trees)')
  process.exit(0)
}

// Check every argument before changing anything, so a mistake can't leave the site half-updated
const fail = (msg) => {
  console.error(`\n${msg}\nNothing was changed and nothing was published.`)
  process.exit(1)
}
const removals = []
const packs = []
for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--dry-run') continue
  if (arg === '--remove') {
    const id = args[++i]
    if (!id || !/^[a-z0-9]+$/.test(id) || !existsSync(join(treesDir, id))) fail(`No published tree "${id ?? ''}". Published now: ${ids().join(', ') || 'none'}.`)
    removals.push(id)
  } else if (arg.startsWith('--')) {
    fail(`Unknown option ${arg}.`)
  } else if (/\.(rmbackup|rmtree|rmgc)$/i.test(arg)) {
    fail(
      `"${basename(arg)}" is a RootsMagic file, not a BetterTree pack.\n` +
        'A backup is not encrypted, so it is never published as it is. Instead:\n' +
        '  1. Open the backup in BetterTree (Trees & sharing, then add a tree).\n' +
        '  2. On that page, create a shareable pack with a passcode. It downloads a bettertree-pack-….zip.\n' +
        '  3. Run: npm run deploy -- <that .zip>',
    )
  } else if (!/\.zip$/i.test(arg)) {
    fail(`"${basename(arg)}" is not a pack. Packs are the bettertree-pack-….zip files made under Trees & sharing.`)
  } else if (!existsSync(resolve(arg))) {
    fail(`File not found: ${arg}`)
  } else {
    const files = unzipSync(readFileSync(resolve(arg)))
    const packIds = [...new Set(Object.keys(files).map((f) => f.split('/')[0]))]
    // Only a pack's own encrypted files are published. Anything else, such as a web page, would be served from the site's own address.
    const packFile = new RegExp(`^${PACK_ID}/(manifest\\.json|tree\\.bin|[mt]/\\d+\\.bin)$`)
    const stray = Object.keys(files).find((name) => !name.endsWith('/') && !packFile.test(name))
    if (stray) fail(`Unexpected file "${stray}" in ${basename(arg)}. A BetterTree pack holds only manifest.json, tree.bin and numbered m/ and t/ files.`)
    for (const id of packIds) {
      if (!new RegExp(`^${PACK_ID}$`).test(id)) fail(`Unexpected folder "${id}" in ${basename(arg)}. Is this a BetterTree pack?`)
      const manifest = files[`${id}/manifest.json`]
      if (!manifest || JSON.parse(new TextDecoder().decode(manifest)).v !== 1) fail(`${basename(arg)} is not a BetterTree pack.`)
      if (Object.keys(files).some((name) => name.includes('..'))) fail(`Unsafe path in ${basename(arg)}.`)
    }
    packs.push({ name: basename(arg), files, packIds })
  }
}

for (const id of removals) {
  rmSync(join(treesDir, id), { recursive: true })
  console.log(`Removed ${id}`)
}
for (const { name: packName, files, packIds } of packs) {
  for (const id of packIds) {
    rmSync(join(treesDir, id), { recursive: true, force: true })
    for (const [name, data] of Object.entries(files)) {
      if (!name.startsWith(`${id}/`) || name.endsWith('/')) continue
      mkdirSync(dirname(join(treesDir, name)), { recursive: true })
      writeFileSync(join(treesDir, name), data)
    }
    console.log(`Added tree ${id} from ${packName}`)
  }
}

writeFileSync(join(treesDir, 'index.json'), JSON.stringify({ trees: ids() }))
console.log(`Publishing ${ids().length} tree(s)`)

run('npm', ['run', 'build'])
const dist = join(root, 'dist')
cpSync(treesDir, join(dist, 'trees'), { recursive: true })
writeFileSync(join(dist, '.nojekyll'), '')

if (dryRun) {
  console.log('Dry run: site built in dist/ (not pushed).')
  process.exit(0)
}

const remote = out('git', ['remote', 'get-url', 'origin'])
const email = out('git', ['config', 'user.email'])
const name = out('git', ['config', 'user.name'])
const tmp = mkdtempSync(join(tmpdir(), 'bettertree-pages-'))
cpSync(dist, tmp, { recursive: true })
const g = (...a) => run('git', a, { cwd: tmp })
g('init', '-q', '-b', 'gh-pages')
g('add', '-A')
g('-c', `user.email=${email}`, '-c', `user.name=${name}`, 'commit', '-q', '-m', `Publish site (${ids().length} trees)`)
g('push', '-q', '--force', remote, 'gh-pages')
rmSync(tmp, { recursive: true, force: true })

const m = /github\.com[:/]([^/]+)\/([^/.]+)/.exec(remote)
console.log(m ? `\nPublished: https://${m[1].toLowerCase()}.github.io/${m[2]}/` : '\nPublished to gh-pages.')
