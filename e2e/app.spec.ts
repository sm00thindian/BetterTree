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
  // The import page navigates home once saving finishes; wait so a test's own navigation isn't overridden
  await page.waitForURL(/#\/$/)
}

async function openNav(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name }).click()
}

test('import, browse and review', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'People')
  // People renders a table on wide screens and cards on phones; only one is visible
  const ivan = page.locator('main').getByText('Ivan Moss Jr.').filter({ visible: true }).first()
  await expect(ivan).toBeVisible()
  await ivan.click()
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
  await expect(page.getByText('Life story')).toBeVisible()
  await openNav(page, 'Review')
  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible()
  await openNav(page, 'Family book')
  await expect(page.getByRole('heading', { name: 'The Moss Family' })).toBeVisible()
})

test('tree: selecting a person offers to re-center or open their profile', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'Family tree')
  await page.getByRole('button', { name: /^Ivan Moss Jr\./ }).click()
  const sheet = page.getByRole('group', { name: 'Selected: Ivan Moss Jr.' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Center here' }).click()
  await expect(page.getByText('Centered on Ivan Moss Jr.')).toBeVisible()
  await page.getByRole('button', { name: /^Ivan Moss Jr\./ }).click()
  await page.getByRole('button', { name: 'Open profile' }).click()
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
})

test('tree: names stay inside their cards', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'Family tree')
  await expect(page.locator('.tree-node').first()).toBeVisible()
  const spilled = await page.evaluate(() =>
    [...document.querySelectorAll('.tree-node')].filter((g) => {
      const card = g.querySelector('rect')!.getBoundingClientRect()
      return [...g.querySelectorAll('text')].some((t) => t.getBoundingClientRect().right > card.right)
    }).length,
  )
  expect(spilled).toBe(0)
})

test('phones: people are listed as cards and controls are finger-sized', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone layout only')
  await importFixture(page)
  for (const name of ['Open menu', 'Search']) {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
    expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(40)
  }
  await openNav(page, 'People')
  await expect(page.locator('main table')).toBeHidden()
  await page.locator('main ul a', { hasText: 'Ivan Moss Jr.' }).click()
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
})

const mainScroll = (page: Page) => page.evaluate(() => document.querySelector('main')!.scrollTop)

test('a new page starts at the top and Back returns to where you were', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 500 })
  await importFixture(page)
  await page.evaluate(() => document.querySelector('main')!.scrollTo(0, 240))
  await expect.poll(() => mainScroll(page)).toBe(240)
  await openNav(page, 'People')
  await expect(page.getByRole('heading', { name: 'People' })).toBeVisible()
  expect(await mainScroll(page)).toBe(0)
  await page.goBack()
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  await expect.poll(() => mainScroll(page)).toBe(240)
})

test('no page scrolls sideways', async ({ page }) => {
  await importFixture(page)
  const overflow = () => page.evaluate(() => document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth)
  for (const route of ['', 'tree', 'people', 'person/1', 'map', 'timeline', 'review', 'media', 'sources', 'book', 'trees']) {
    await page.goto(`/#/${route}`)
    await expect(page.locator('main h1').first()).toBeVisible()
    await expect.poll(overflow, `/${route}`).toBeLessThanOrEqual(0)
  }
  await page.goto('/#/insights')
  for (const tab of ['Social', 'Culture', 'Geography', 'Correlations']) {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await expect.poll(overflow, `insights ${tab}`).toBeLessThanOrEqual(0)
  }
})

test('the tree switcher closes on Escape and on a click outside', async ({ page }) => {
  await importFixture(page)
  const menuButton = page.getByRole('button', { name: 'Open menu' })
  if (await menuButton.isVisible()) await menuButton.click()
  const trigger = page.locator('button[aria-haspopup="menu"]')
  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.locator('aside').getByText('BetterTree').click()
  await expect(page.getByRole('menu')).toBeHidden()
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
