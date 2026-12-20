// Collects the license notices of everything bundled into the site.
// Most of those licenses (MIT, ISC, BSD, OFL, Hippocratic) require the notice
// to travel with copies, and the bundler strips them from the JavaScript.
//
//   node scripts/notices.mjs [outFile]     default: dist/THIRD-PARTY-LICENSES.txt
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = process.argv[2] ?? join(root, 'dist', 'THIRD-PARTY-LICENSES.txt')

// Every installed production dependency, direct or not. A superset of what ends up in the bundle.
let listing
try {
  listing = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
} catch (e) {
  // npm exits non-zero for peer-dependency warnings but still prints the tree
  listing = e.stdout ?? ''
}
const dirs = [...new Set(listing.split('\n').map((l) => l.trim()).filter((l) => l && l !== root))]
if (dirs.length === 0) throw new Error('No production dependencies found: is node_modules installed?')

const packages = dirs
  .map((dir) => {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f))
    return { name: pkg.name, version: pkg.version, license: typeof pkg.license === 'string' ? pkg.license : 'see text', text: file ? readFileSync(join(dir, file), 'utf8').trim() : undefined, home: pkg.homepage }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

const rule = '='.repeat(78)
const body = packages
  .map((p) => [rule, `${p.name} ${p.version}`, `License: ${p.license}`, p.home ? `Project: ${p.home}` : undefined, rule, '', p.text ?? `No license file is shipped with this package. It is offered under the ${p.license} license.`, ''].filter((l) => l !== undefined).join('\n'))
  .join('\n')

const header = [
  'BetterTree: third-party software and fonts',
  '',
  'BetterTree itself is licensed under the Apache License, Version 2.0.',
  'The site also includes the packages below, each under its own license.',
  '',
  '',
].join('\n')

if (!existsSync(dirname(out))) throw new Error(`Output folder ${dirname(out)} does not exist: run the site build first.`)
writeFileSync(out, header + body)
console.log(`Wrote notices for ${packages.length} packages to ${out}`)
