#!/usr/bin/env node
// Publish BetterTree to GitHub Pages (gh-pages branch).
//
//   npm run deploy                build & publish
//   npm run deploy -- --dry-run   build dist/ but don't push
//
// Only the app is published, never a tree, encrypted or not.

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const run = (cmd, a, opts = {}) => execFileSync(cmd, a, { stdio: 'inherit', cwd: root, ...opts })
const out = (cmd, a, opts = {}) => execFileSync(cmd, a, { cwd: root, encoding: 'utf8', ...opts }).trim()

const fail = (msg) => {
  console.error(`\n${msg}\nNothing was changed and nothing was published.`)
  process.exit(1)
}
const extra = args.find((a) => a !== '--dry-run')
if (extra) {
  fail(
    extra.startsWith('--')
      ? `Unknown option ${extra}.`
      : `Trees are not published with the site, so "${extra}" was not used.\nTo share a tree, send its pack file to your family and tell them the passcode separately. They open it on the site.`,
  )
}
// A copy of the site made when trees could be published may still have some up, and this would take them down
const oldTrees = join(root, 'published', 'trees')
const kept = existsSync(oldTrees) ? readdirSync(oldTrees, { withFileTypes: true }).filter((d) => d.isDirectory()) : []
if (kept.length) {
  fail(`Trees are no longer published with the site, and published/trees holds ${kept.length}: ${kept.map((d) => d.name).join(', ')}.\nPublishing now would take them off your site. Send your family the pack file instead, then delete the published folder and run this again.`)
}

run('npm', ['run', 'build'])
const dist = join(root, 'dist')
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
g('-c', `user.email=${email}`, '-c', `user.name=${name}`, 'commit', '-q', '-m', 'Publish site')
g('push', '-q', '--force', remote, 'gh-pages')
rmSync(tmp, { recursive: true, force: true })

const m = /github\.com[:/]([^/]+)\/([^/.]+)/.exec(remote)
console.log(m ? `\nPublished: https://${m[1].toLowerCase()}.github.io/${m[2]}/` : '\nPublished to gh-pages.')
