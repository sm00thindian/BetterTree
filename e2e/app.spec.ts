import { expect, test, type Page } from '@playwright/test'
import initSqlJs from 'sql.js'
import { unzipSync } from 'fflate'
import { SCHEMA } from '../src/lib/__tests__/schema'

// End-to-end: import a (fictional) RootsMagic database, browse, create an
// encrypted pack, then unlock that pack in a brand-new browser profile with the
// passcode. The site's /trees/ folder is served from the pack via routing.

async function fixtureDb() {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  return Buffer.from(db.export())
}

async function importFixture(page: Page) {
  await page.goto('/')
  await expect(page.getByText('Open a shared tree', { exact: true })).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: await fixtureDb() })
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
}

async function openNav(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name }).click()
}

test('import, browse and review', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'People')
  await expect(page.getByText('Ivan Moss Jr.').first()).toBeVisible()
  await page.getByText('Ivan Moss Jr.').first().click()
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
  await expect(page.getByText('Life story')).toBeVisible()
  await openNav(page, 'Review')
  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible()
  await openNav(page, 'Family book')
  await expect(page.getByRole('heading', { name: 'The Moss Family' })).toBeVisible()
})

test('shareable pack unlocks with its passcode only', async ({ page, browser }) => {
  test.slow()
  await importFixture(page)
  await page.goto('/#/trees')
  await page.getByRole('button', { name: 'Create shareable pack' }).click()
  const pass = 'maple river tuesday lantern'
  await page.getByPlaceholder(/Passcode, e.g./).fill(pass)
  await page.getByPlaceholder('Repeat passcode').fill(pass)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Create pack' }).click()
  const zip = unzipSync(new Uint8Array(await (await (await download).createReadStream()).toArray().then((c) => Buffer.concat(c))))
  const ids = [...new Set(Object.keys(zip).map((k) => k.split('/')[0]))]
  expect(ids).toHaveLength(1)
  expect(new TextDecoder().decode(zip[`${ids[0]}/manifest.json`])).not.toContain('Moss')

  // A visitor with an empty browser profile
  const visitor = await browser.newContext()
  const v = await visitor.newPage()
  await v.route('**/trees/**', (route) => {
    const path = new URL(route.request().url()).pathname.split('/trees/')[1]
    if (path === 'index.json') return route.fulfill({ json: { trees: ids } })
    const body = zip[path]
    return body ? route.fulfill({ body: Buffer.from(body) }) : route.fulfill({ status: 404 })
  })
  await v.goto('/')
  await v.getByLabel('Passcode').fill('not the passcode')
  await v.getByRole('button', { name: /Unlock/ }).click()
  await expect(v.getByText('That passcode doesn’t open any tree on this site.')).toBeVisible({ timeout: 20_000 })
  await v.getByLabel('Passcode').fill(pass)
  await v.getByRole('button', { name: /Unlock/ }).click()
  await expect(v.getByRole('heading', { name: /The Moss family/ })).toBeVisible({ timeout: 20_000 })

  // Persists between sessions
  await v.reload()
  await expect(v.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  await visitor.close()
})
