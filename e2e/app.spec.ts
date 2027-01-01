import { expect, test, type Page } from '@playwright/test'
import initSqlJs from 'sql.js'
import { unzipSync, zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { DETAILS, HOUSEHOLD, SCHEMA, SHARED } from '../src/lib/__tests__/schema'

// End-to-end: import a (fictional) RootsMagic database, browse, create an
// encrypted pack, then open that file in a brand-new browser profile with the
// passcode.

async function fixtureDb(extraSql?: string) {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  if (extraSql) db.exec(extraSql)
  return Buffer.from(db.export())
}

async function importFixture(page: Page, extraSql?: string) {
  await page.goto('/')
  await expect(page.getByText('Open a shared tree', { exact: true })).toBeVisible()
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: await fixtureDb(extraSql) })
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  // The import page navigates home once saving finishes; wait so a test's own navigation isn't overridden
  await page.waitForURL(/#\/$/)
}

/** Import a backup with one tiny image, stored under the key RootsMagic would give it */
async function importBackupWithPhoto(page: Page, media?: { file?: string; bytes?: Uint8Array; caption?: string }) {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  // A test can put a different file in the photo's place, or give it another caption
  if (media?.file) db.run('UPDATE MultimediaTable SET MediaFile = ? WHERE MediaID = 1', [media.file])
  if (media?.caption) db.run('UPDATE MultimediaTable SET Caption = ? WHERE MediaID = 1', [media.caption])
  const [mediaPath, mediaFile] = db.exec('SELECT MediaPath, MediaFile FROM MultimediaTable WHERE MediaID = 1')[0].values[0] as string[]
  // Upper-case MD5 of "<MediaPath>\<MediaFile>", as in a real .rmbackup
  const key = createHash('md5').update(`${mediaPath}\\${mediaFile}`).digest('hex').toUpperCase()
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  const backup = zipSync({ 'moss.rmtree': db.export(), [`media/${key}.${mediaFile.split('.').pop()}`]: media?.bytes ?? new Uint8Array(png) })
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmbackup', mimeType: 'application/octet-stream', buffer: Buffer.from(backup) })
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  await page.waitForURL(/#\/$/)
}

async function openSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore a sample family' }).click()
  await page.waitForURL(/#\/$/)
}

/** Choose a shared pack's file on the landing page */
async function choosePack(page: Page, name: string, bytes: Uint8Array) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Choose the pack file/ }).click()
  await (await chooser).setFiles({ name, mimeType: 'application/zip', buffer: Buffer.from(bytes) })
}

async function openNav(page: Page, name: string) {
  // Below 1024px the sidebar is a drawer. Wait for its button instead of checking once:
  // right after a navigation the page may not have rendered yet, and the closed drawer is inert.
  if ((page.viewportSize()?.width ?? 1280) < 1024) await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation').getByRole('link', { name }).click()
}

/** Make a pack of the open tree in the share panel, which must be open, and hand back the file it downloads */
async function makePack(page: Page, pass: string) {
  await page.getByPlaceholder(/Passcode, e.g./).fill(pass)
  await page.getByPlaceholder('Repeat passcode').fill(pass)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Create pack' }).click()
  const d = await download
  return { name: d.suggestedFilename(), bytes: Buffer.concat(await (await d.createReadStream()).toArray()) }
}

test('landing: explains the RootsMagic steps and is installable', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Using your own tree' })).toBeVisible()
  await expect(page.getByText('Save a copy of your tree')).toBeVisible()
  await expect(page.getByText('Tested with RootsMagic 12')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Licenses' })).toHaveAttribute('href', './THIRD-PARTY-LICENSES.txt')
  // The manifest and every icon it names are served
  const res = await page.request.get('/manifest.webmanifest')
  expect(res.ok()).toBe(true)
  const manifest = (await res.json()) as { display: string; icons: { src: string }[] }
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3)
  for (const icon of manifest.icons) expect((await page.request.get(`/${icon.src}`)).ok(), icon.src).toBe(true)
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1)
})

test('landing: phones are offered a Home Screen shortcut, desktops are not', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(page.getByText('Open a shared tree', { exact: true })).toBeVisible()
  const hint = page.getByRole('region', { name: 'Add BetterTree to your Home Screen' })
  if (testInfo.project.name !== 'phone') {
    await expect(hint).toHaveCount(0)
    return
  }
  await expect(hint).toBeVisible()
  await hint.getByRole('button', { name: 'Dismiss' }).click()
  await expect(hint).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Open a shared tree', { exact: true })).toBeVisible()
  await expect(hint).toHaveCount(0)
})

test('landing: a visitor can explore a made-up sample family before opening their own', async ({ page }) => {
  await openSample(page)
  await expect(page.getByText('This is a sample family.')).toBeVisible()
  await expect(page.getByRole('heading', { name: /The Haugen family/ })).toBeVisible()
  // It came from no program, so none is named
  await page.goto('/#/review')
  await expect(page.getByText('Fix them in your family tree program')).toBeVisible()
  // Its places are already located, so the map needs no lookup
  await page.goto('/#/map')
  await expect(page.locator('.leaflet-container')).toBeVisible()
  await expect(page.getByRole('button', { name: /Locate places/ })).toHaveCount(0)
  // The note leads to the landing page, where the sample is listed like any other tree
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Open your own tree' }).click()
  await expect(page.getByRole('button', { name: /Sample family \(made up\)/ })).toBeVisible()
  // Opening it again does not make a second copy
  await page.getByRole('button', { name: 'Explore a sample family' }).click()
  await page.waitForURL(/#\/$/)
  await page.goto('/#/import')
  await expect(page.getByRole('button', { name: /Sample family \(made up\)/ })).toHaveCount(1)
})

test('locating places goes on across pages, which show it, and the browser asks before the tab is closed', async ({ page }) => {
  // The first two lookups wait until the test lets them go, and the second is refused
  const go: (() => void)[] = []
  const held = [0, 1].map((i) => new Promise<void>((resolve) => (go[i] = resolve)))
  let asked = 0
  await page.route('**/nominatim.openstreetmap.org/search**', async (route) => {
    const nth = asked++
    await held[nth]
    if (nth > 0) return route.fulfill({ status: 503 })
    return route.fulfill({ json: [{ lat: '45.42', lon: '-75.69', display_name: 'x', address: { country: 'Canada' } }] })
  })
  const questions: string[] = []
  page.on('dialog', (d) => {
    questions.push(d.type())
    return d.dismiss()
  })
  // The family's own place, and a second one for the lookup to break off at
  await importFixture(page, "INSERT INTO PlaceTable VALUES (3,0,'Brannock, Ector, Texas, USA',0)")
  await openNav(page, 'Map')
  await page.getByRole('button', { name: /Locate \d+ places/ }).click()
  await expect(page.getByRole('button', { name: /^Stop/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Locating places/ })).toHaveCount(0)

  await openNav(page, 'People')
  const status = page.getByRole('link', { name: /Locating places/ })
  await expect(status).toContainText(/Locating places, 0 of \d/)
  await page.close({ runBeforeUnload: true })
  await expect.poll(() => questions).toEqual(['beforeunload'])
  go[0]()
  await expect(status).toContainText(/Locating places, 1 of \d/)

  go[1]()
  // It breaks off, and says so until the map is opened to go on
  await expect(status).toContainText('Locating places stopped')
  await status.click()
  await expect(page.getByText('Geocoding stopped because of a network error.')).toBeVisible()
  await openNav(page, 'People')
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible()
  await expect(status).toHaveCount(0)
  // Nor does it come back after the landing page, which is outside the layout
  await page.goto('/#/import')
  await expect(page.getByText('Trees on this device')).toBeVisible()
  await page.goto('/#/people')
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible()
  await expect(status).toHaveCount(0)
  await openNav(page, 'Map')
  // With nothing under way there is nothing to ask
  await page.reload()
  await expect(page.getByRole('button', { name: /Locate \d+ places/ })).toBeVisible()
  expect(questions).toHaveLength(1)
})

test('map: a place written as only a town name is looked up as the fuller place its own people have', async ({ page }) => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  // Fictional: Ivan's residence is entered as "Brannock" and his burial as the same town written out
  db.exec(`
    INSERT INTO FactTypeTable VALUES (1001, 'Residence'), (1002, 'Census');
    INSERT INTO PlaceTable VALUES (3,0,'Brannock',0), (4,0,'Brannock, Ector, Texas, USA',0);
    INSERT INTO EventTable VALUES (6,1001,0,1,3,0,'D.+19300000..+00000000..',1,'',''), (7,1002,0,1,4,0,'D.+19200000..+00000000..',1,'','');
  `)
  const asked: string[] = []
  await page.route('**/nominatim.openstreetmap.org/search**', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') ?? ''
    asked.push(q)
    // A lookup service answers a bare name with the best-known town of that name, here one overseas
    const hit = q === 'Brannock' ? { lat: '46.48', lon: '30.72', display_name: 'Brannock, Ukraine', address: { country: 'Ukraine' } } : /Texas/.test(q) ? { lat: '31.85', lon: '-102.37', display_name: 'Brannock, Texas', address: { country: 'United States', state: 'Texas' } } : { lat: '45.42', lon: '-75.69', display_name: q, address: { country: 'Canada' } }
    return route.fulfill({ json: [hit] })
  })
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) })
  await page.waitForURL(/#\/$/)
  await page.goto('/#/map')
  await page.getByRole('button', { name: /Locate \d+ places/ }).click()
  await expect(page.getByText('3 located places shown')).toBeVisible({ timeout: 30_000 })
  expect(asked.some((q) => /Texas/.test(q))).toBe(true)
  expect(asked).not.toContain('Brannock')
  // Still located after a reload, with nothing more to look up
  await page.reload()
  await expect(page.getByText('3 located places shown')).toBeVisible()
  await expect(page.getByRole('button', { name: /Locate \d+ places/ })).toHaveCount(0)
  expect(asked).not.toContain('Brannock')
})

test('heritage: recorded groups count, and record evidence only when asked', async ({ page }) => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  // Fictional: a custom Tribe fact on Ivan, and Ruth cited in a (made-up) roll
  db.exec(`
    INSERT INTO FactTypeTable VALUES (1000, 'Tribe');
    INSERT INTO EventTable VALUES (6,1000,0,1,0,0,'.',1,'Wenonah Band','');
    INSERT INTO SourceTable VALUES (2,'Register of the Half-Breed Menominee, 1849, Article 3 claims under the treaty, with the commissioners'' report and schedules','');
    INSERT INTO CitationTable VALUES (2,2,'p. 3','');
    INSERT INTO CitationLinkTable VALUES (3,2,0,2);
  `)
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) })
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  await page.waitForURL(/#\/$/)

  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Documented heritage' }) })
  await expect(card.getByRole('img', { name: /Wenonah Band 50%, Not recorded 50%/ })).toBeVisible()
  const toggle = card.getByRole('checkbox', { name: /Include groups that records name for ancestors \(1 person\)/ })
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await expect(card.getByRole('img', { name: /Wenonah Band 50%, Menominee \(from records\) 50%/ })).toBeVisible()
  await card.getByRole('button', { name: 'Who these come from' }).click()
  await expect(card.getByText(/Named in Register of the Half-Breed Menominee/)).toBeVisible()
  // A long record title wraps inside the card; it must not push the page wider than the screen
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  expect(await card.evaluate((el) => el.getBoundingClientRect().right - window.innerWidth)).toBeLessThanOrEqual(0)
  // The choice is the viewer's and is remembered
  await page.reload()
  await expect(card.getByRole('checkbox', { name: /Include groups that records name/ })).toBeChecked()

  await page.goto('/#/person/1')
  await expect(page.getByText('Tribe:')).toBeVisible()
  await expect(page.getByText('Wenonah Band')).toBeVisible()
  await page.goto('/#/person/2')
  await expect(page.getByText(/In records:.*Named in Register of the Half-Breed Menominee/)).toBeVisible()
})

test('heritage: Indigenous land, history for connected families, and a typed-in DNA estimate', async ({ page }) => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  // Fictional: Ivan has a Tribe fact; Ruth lived on a (made-up) reserve
  db.exec(`
    INSERT INTO FactTypeTable VALUES (1000, 'Tribe'), (1001, 'Residence');
    INSERT INTO PlaceTable VALUES (3,0,'Wenonah Indian Reserve No. 3, Ontario, Canada',0);
    INSERT INTO EventTable VALUES (6,1000,0,1,0,0,'.',1,'Wenonah Band',''), (7,1001,0,2,3,0,'D.+19300000..+00000000..',1,'','');
  `)
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) })
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  await page.waitForURL(/#\/$/)

  await page.goto('/#/person/2')
  await expect(page.getByText('Indigenous land', { exact: false }).first()).toBeVisible()

  // Ivan lived in Canada and has a Tribe fact, so Canada's residential schools are part of his life story
  await page.goto('/#/person/1')
  await page.getByRole('checkbox', { name: 'Historical context' }).check()
  await expect(page.getByText('Residential schools (Canada)')).toBeVisible()

  await page.goto('/#/insights')
  await page.getByRole('button', { name: 'Culture' }).click()
  const dna = page.locator('section', { has: page.getByRole('heading', { name: 'DNA estimate' }) })
  await dna.getByRole('button', { name: 'Add your estimate' }).click()
  await dna.getByLabel('Region or community').fill('Wenonah Lakes')
  await dna.getByLabel('Percent').fill('60')
  await dna.getByRole('button', { name: 'Add' }).click()
  await dna.getByLabel('Region or community').fill('Northern Isles')
  await dna.getByLabel('Percent').fill('50')
  await dna.getByRole('button', { name: 'Add' }).click()
  await expect(dna.getByRole('alert')).toContainText('more than 100%')
  await dna.getByRole('button', { name: 'Done' }).click()
  await expect(dna.getByRole('img', { name: /Wenonah Lakes 60%, Not entered 40%/ })).toBeVisible()
  // Kept on this device for this tree
  await page.reload()
  await page.getByRole('button', { name: 'Culture' }).click()
  await expect(dna.getByRole('img', { name: /Wenonah Lakes 60%/ })).toBeVisible()
})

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

test('profile: the life story leads with the person and shows sources per event', async ({ page }) => {
  await importFixture(page)
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
  // History is collapsed to one line until asked for
  const history = page.getByRole('button', { name: /historical events? during this life/ })
  await expect(history).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Historical context' })).not.toBeChecked()
  // A sourced event opens its citations in place
  const story = page.locator('section', { hasText: 'Life story' }).first()
  await story.getByRole('button', { name: '1 source' }).first().click()
  await expect(story.getByText('1911 Census of Canada')).toBeVisible()
  // Turning history on is remembered
  await history.click()
  await expect(page.getByRole('checkbox', { name: 'Historical context' })).toBeChecked()
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Historical context' })).toBeChecked()
})

test('review: a whole check can be marked reviewed and undone', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'Review')
  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible()
  // Checks are a list on wide screens and a picker on narrow ones
  const picker = page.getByLabel('Check', { exact: true })
  if (await picker.isVisible()) await picker.selectOption({ index: 1 })
  else await page.locator('[data-checks] button').nth(1).click()
  await page.getByRole('button', { name: /^Mark (all \d+ )?reviewed$/ }).click()
  await expect(page.getByRole('status')).toContainText(/Marked \d+ findings? in/)
  await expect(page.getByText('Nothing left to review here.')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Nothing left to review here.')).toBeHidden()
  // Grouping by person keeps every finding, under one heading per person
  await page.getByRole('button', { name: 'By person' }).click()
  await expect(page.locator('main').getByRole('button', { name: 'Mark as reviewed' }).first()).toBeVisible()
})

test('overview: the setup checklist tracks progress and can be dismissed', async ({ page }) => {
  await importFixture(page)
  const checklist = page.getByRole('region', { name: 'Get the most from this tree' })
  await expect(checklist).toBeVisible()
  await checklist.getByRole('button', { name: 'Keep as home' }).click()
  await expect(checklist.getByText('Confirm the home person · Done')).toBeVisible()
  await checklist.getByRole('button', { name: 'Hide setup checklist' }).click()
  await expect(checklist).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { name: /The Moss family/ })).toBeVisible()
  await expect(checklist).toBeHidden()
})

test('navigation: profiles sit under People, have a back link and name the tab', async ({ page }) => {
  await importFixture(page)
  await expect(page).toHaveTitle('Overview · BetterTree')
  await openNav(page, 'People')
  await expect(page).toHaveTitle('People · BetterTree')
  // Filters are kept in the URL
  // Typed and changed back to back: the second change must not drop the first
  await page.getByLabel('Filter by name or year').pressSequentially('ivan')
  await page.getByLabel('Sort by').selectOption('name')
  await expect(page).toHaveURL(/q=ivan/)
  await expect(page).toHaveURL(/sort=name/)
  await page.locator('main').getByText('Ivan Moss Jr.').filter({ visible: true }).first().click()
  await expect(page).toHaveTitle('Ivan Moss Jr. · BetterTree')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'People' })).toHaveClass(/text-accent-strong/)
  // Back to the list as it was left
  await page.locator('main').getByRole('link', { name: 'People', exact: true }).click()
  await expect(page.getByLabel('Filter by name or year')).toHaveValue('ivan')
  await expect(page.getByLabel('Sort by')).toHaveValue('name')
})

test('navigation: a hidden living person never names the tab', async ({ page }) => {
  await importFixture(page)
  await page.goto('/#/person/3')
  await expect(page).toHaveTitle('Tess Moss · BetterTree')
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('button', { name: 'Hide living people' }).click()
  await expect(page).toHaveTitle('Living person · BetterTree')
})

test('search: finds places, surnames, sources and pages, and remembers recent profiles', async ({ page }) => {
  await importFixture(page)
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
  const open = async () => {
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible()
  }
  const results = page.getByRole('listbox', { name: 'Results' })
  // Empty: the home person and what was just viewed
  await open()
  await expect(results.getByText('Home person')).toBeVisible()
  await expect(results.getByText('Recently viewed')).toBeVisible()
  await expect(results.getByRole('option', { name: /Ivan Moss Jr\./ })).toBeVisible()
  // A place opens on the map
  await page.getByRole('combobox', { name: 'Search this tree' }).fill('ottawa')
  await expect(results.getByText('Places')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/map\?place=1/)
  await expect(page).toHaveTitle('Map · BetterTree')
  // A source opens the Sources list filtered to it
  await open()
  await page.getByRole('combobox', { name: 'Search this tree' }).fill('census')
  await results.getByRole('option', { name: /1911 Census of Canada/ }).click()
  await expect(page.getByLabel('Search sources')).toHaveValue('1911 Census of Canada')
  // A surname filters People, and a page name goes to the page
  await open()
  await page.getByRole('combobox', { name: 'Search this tree' }).fill('moss')
  await results.getByRole('option', { name: /^Moss/ }).click()
  await expect(page).toHaveURL(/#\/people\?surname=Moss/)
  await open()
  await page.getByRole('combobox', { name: 'Search this tree' }).fill('timel')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible()
  // Escape closes it
  await open()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Search' })).toBeHidden()
})

test('feedback: offered on the landing page and in the sidebar, without tree details', async ({ page }) => {
  // The address is a local build setting, so this passes with or without one
  const safe = (href: string | null) => {
    expect(href).toMatch(/^(mailto:|https:\/\/github\.com\/)/)
    if (href!.startsWith('mailto:')) {
      const body = decodeURIComponent(href!.split('&body=')[1])
      expect(body).toMatch(/Page: (Landing page|Overview)/)
      expect(body).not.toMatch(/Moss|Lee|#\//)
    }
  }
  await page.goto('/')
  safe(await page.getByRole('link', { name: 'Send feedback' }).getAttribute('href'))
  await importFixture(page)
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  safe(await page.getByRole('link', { name: 'Send feedback' }).getAttribute('href'))
})

test('landing: a file that is not a backup is explained inside the drop zone', async ({ page }) => {
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
  const zone = page.locator('label', { hasText: 'Open your own tree' })
  await expect(zone.getByRole('alert')).toContainText('Choose a RootsMagic backup')
})

test('landing: what is wrong with a dropped file shows even while a picker is awaited', async ({ page }) => {
  await page.goto('/')
  const zone = page.locator('label', { hasText: 'Open your own tree' })
  const chooser = page.waitForEvent('filechooser')
  await zone.click()
  await chooser
  await expect(zone.getByRole('status')).toContainText('Waiting for your file')
  const dataTransfer = await page.evaluateHandle(() => {
    const d = new DataTransfer()
    d.items.add(new File(['hello'], 'notes.txt'))
    return d
  })
  await zone.dispatchEvent('drop', { dataTransfer })
  await expect(zone.getByRole('alert')).toContainText('Choose a RootsMagic backup')
  await expect(zone.getByRole('status')).toHaveCount(0)
})

test('people: each row keeps its relationship on one line', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'phones show cards instead of the table')
  await importFixture(page)
  await openNav(page, 'People')
  const rows = page.locator('tbody tr')
  await expect(rows.first()).toBeVisible()
  const heights = await rows.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)))
  expect(new Set(heights).size).toBe(1)
  await expect(page.getByRole('img', { name: 'Direct ancestor' }).first()).toBeVisible()
})

test('tree: arrow keys move between relatives and Enter selects', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'Family tree')
  // One Tab stop for the whole chart: the person at its center
  const center = page.getByRole('button', { name: /center of the tree/ })
  await expect(center).toBeVisible()
  await center.focus()
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
  await page.keyboard.press('ArrowLeft')
  expect(await focused()).toMatch(/^(Ivan Moss Jr\.|Ruth Lee)/)
  const parent = await focused()
  await page.keyboard.press('ArrowRight')
  expect(await focused()).toMatch(/center of the tree/)
  await page.keyboard.press('ArrowLeft')
  expect(await focused()).toBe(parent)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('group', { name: /^Selected: (Ivan Moss Jr\.|Ruth Lee)/ })).toBeVisible()
  // The fan chart works the same way
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Fan chart' }).click()
  await page.getByRole('button', { name: /center of the chart/ }).focus()
  await page.keyboard.press('ArrowUp')
  expect(await focused()).toMatch(/generation 1/)
})

test('media: the lightbox keeps keyboard focus inside and gives it back', async ({ page }) => {
  await importBackupWithPhoto(page)
  await openNav(page, 'Media')
  const tile = page.locator('main button', { has: page.locator('img') }).first()
  await expect(tile).toBeVisible()
  await tile.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(tile).toBeFocused()
})

test('media: a record image attached to a person is filed by what it records, and that can be changed', async ({ page }) => {
  // Fictional: a scan of a baptism entry attached straight to Ivan, the way many trees hold their records
  await importBackupWithPhoto(page, { caption: '1920 baptism - Ivan Moss' })
  const avatar = page.locator('main .rounded-full img')

  // It is a record of a baptism, not a photo of him, and is not used as his picture
  await page.goto('/#/media?cat=record')
  await expect(page.getByRole('heading', { name: /^Baptism records/ })).toBeVisible()
  await page.goto('/#/media?cat=portrait')
  await expect(page.getByText('Nothing matches.')).toBeVisible()
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { name: 'Ivan Moss Jr.' })).toBeVisible()
  const tile = page.locator('main button.break-inside-avoid', { hasText: 'Baptism record' })
  await expect(tile).toBeVisible()
  await expect(avatar).toHaveCount(0)

  // The viewer says what it was filed as and lets the reader correct it
  await tile.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Baptism record for Ivan Moss Jr.')).toBeVisible()
  const filedAs = dialog.getByLabel('Filed as')
  await expect(filedAs).toHaveValue('Baptism')
  await filedAs.selectOption('photo')
  // It stays in view after being re-filed
  await expect(dialog.getByText('Photo of Ivan Moss Jr.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Reset' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(avatar.filter({ visible: true }).first()).toBeVisible()

  // The choice is kept on this device
  await page.reload()
  await expect(avatar.filter({ visible: true }).first()).toBeVisible()
  await page.goto('/#/media?cat=portrait')
  await page.locator('main button.break-inside-avoid', { hasText: 'Photo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByRole('dialog').getByLabel('Filed as')).toHaveValue('Baptism')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Reset' })).toHaveCount(0)
})

test('media: a saved web page is shown without running it, and its link only downloads', async ({ page }) => {
  const saved = '<!doctype html><p>Parish register</p><script>document.body.append("script ran")</script>'
  await importBackupWithPhoto(page, { file: 'register.html', bytes: new TextEncoder().encode(saved) })
  await page.goto('/#/media?cat=document')
  await page.locator('main button.break-inside-avoid').first().click()
  const dialog = page.getByRole('dialog')
  // Shown from its text in a frame with no scripts, never from a URL of this site
  const frame = dialog.locator('iframe')
  await expect(frame).toHaveAttribute('sandbox', '')
  await expect(frame).toHaveAttribute('srcdoc', /Parish register/)
  expect(await frame.getAttribute('src')).toBeNull()
  await expect(dialog.frameLocator('iframe').getByText('Parish register')).toBeVisible()
  await expect(dialog.frameLocator('iframe').getByText('script ran')).toHaveCount(0)
  // The file's own link is typed so a browser can only download it, not open it as a page
  await expect(dialog.getByRole('link', { name: 'Full size' })).toHaveCount(0)
  const href = await dialog.getByRole('link', { name: 'Download' }).getAttribute('href')
  expect(await page.evaluate(async (u) => (await fetch(u)).headers.get('content-type'), href!)).toBe('application/octet-stream')
})

test('preferences: the first visit follows the system theme, and a choice sticks', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'light' })
  const page = await context.newPage()
  await importFixture(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('button', { name: 'Midnight theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await context.close()
})

test('phones: the closed menu is out of the tab order', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'the sidebar is a drawer only on narrow screens')
  await importFixture(page)
  const drawer = page.locator('aside').first()
  await expect(drawer).toHaveAttribute('inert', '')
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(drawer).not.toHaveAttribute('inert', '')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveAttribute('inert', '')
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
  for (const route of ['', 'tree', 'people', 'person/1', 'related', 'map', 'timeline', 'review', 'census', 'societies', 'media', 'sources', 'facts', 'book', 'trees']) {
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

test('a name too long for the screen is cut short, and does not widen the page', async ({ page }) => {
  const long = 'Bartholomew Alexander Montgomery Fitzwilliam Cornelius Augustus Theodore Maximilian Ferdinand'
  const ged = ['0 HEAD', '1 CHAR UTF-8', '0 @I1@ INDI', '1 NAME Nell /Ashdown/', '1 SEX F', '1 BIRT', '2 DATE 1850', '1 FAMS @F1@', '0 @I2@ INDI', `1 NAME ${long} /Ashdown/`, '1 SEX M', '1 BIRT', '2 DATE 1848', '1 FAMS @F1@', '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '0 TRLR'].join('\n')
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'ashdown.ged', mimeType: 'text/plain', buffer: Buffer.from(ged) })
  await page.waitForURL(/#\/$/)
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { name: 'Nell Ashdown' })).toBeVisible()
  // A phone, a small tablet, a tablet and a computer
  for (const width of [390, 600, 820, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => page.evaluate(() => document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth), `${width} wide`).toBeLessThanOrEqual(0)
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

test('a pack sent as a file opens with its passcode, photos included', async ({ page, browser }) => {
  test.slow()
  await importBackupWithPhoto(page)
  await page.goto('/#/trees')
  await page.getByRole('button', { name: 'Create shareable pack' }).click()
  const pass = 'maple river tuesday lantern'
  const full = await makePack(page, pass)
  // The panel explains how to send it, and where family opens it
  const made = page.getByRole('status').filter({ hasText: 'Pack created' })
  await expect(made).toContainText('Send it to family')
  await expect(made).toContainText('Choose the pack file')
  const fullZip = unzipSync(new Uint8Array(full.bytes))
  const fullNames = Object.keys(fullZip)
  // Nothing says whose tree it is outside the encryption
  expect(new TextDecoder().decode(fullZip[fullNames.find((n) => n.endsWith('/manifest.json'))!])).not.toContain('Moss')
  expect(fullNames.some((n) => /\/m\/\d+\.bin$/.test(n))).toBe(true)

  // "Small previews only" leaves the full-size files out
  await page.getByLabel('Photos and documents').selectOption('previews')
  const small = await makePack(page, pass)
  const smallNames = Object.keys(unzipSync(new Uint8Array(small.bytes)))
  expect(smallNames.some((n) => /\/m\/\d+\.bin$/.test(n))).toBe(false)
  expect(smallNames.some((n) => /\/t\/\d+\.bin$/.test(n))).toBe(true)

  // A relative with an empty browser
  const visitor = await browser.newContext()
  const v = await visitor.newPage()
  const requested: string[] = []
  await v.route('**/trees/**', (route) => {
    requested.push(route.request().url())
    return route.fulfill({ status: 404 })
  })
  await v.goto('/')
  const card = v.locator('form', { hasText: 'Open a shared tree' })
  await choosePack(v, full.name, full.bytes)
  await expect(card.getByText(full.name)).toBeVisible()
  await v.getByLabel('Passcode').fill('not the passcode')
  await card.getByRole('button', { name: /Open file/ }).click()
  await expect(card.getByRole('alert')).toContainText('doesn’t open this file', { timeout: 20_000 })
  await v.getByLabel('Passcode').fill(pass)
  await card.getByRole('button', { name: /Open file/ }).click()
  await expect(v.getByRole('heading', { name: /The Moss family/ })).toBeVisible({ timeout: 20_000 })

  // The photo came with it, and the site was asked for no tree
  await openNav(v, 'Media')
  await expect(v.locator('main button img').first()).toBeVisible()
  expect(requested).toEqual([])

  // It stays between visits, and is listed as shared
  await v.reload()
  await expect(v.locator('main button img').first()).toBeVisible()
  await v.goto('/#/trees')
  await expect(v.getByText('Shared', { exact: true })).toBeVisible()

  // The visitor chooses a home person on it
  await v.goto('/#/person/2')
  await v.getByRole('button', { name: 'Set as home' }).click()
  await expect(v.getByRole('button', { name: 'Set as home' })).toHaveCount(0)

  // The previews-only pack opens too, and still shows the photo
  await v.goto('/#/import')
  // Dropped on the "own backup" box, a pack is handed to the shared-tree card
  await v.locator('label input[type=file]').setInputFiles({ name: small.name, mimeType: 'application/zip', buffer: small.bytes })
  const card2 = v.locator('form', { hasText: 'Open a shared tree' })
  await expect(card2.getByText(small.name)).toBeVisible()
  await v.getByLabel('Passcode').fill(pass)
  await card2.getByRole('button', { name: /Open file/ }).click()
  await v.waitForURL(/#\/$/)
  await openNav(v, 'Media')
  await expect(v.locator('main button img').first()).toBeVisible()
  // It is a later pack of the same tree, so the home person chosen on the first came along
  await v.goto('/#/person/2')
  await expect(v.getByRole('heading', { level: 1, name: 'Ruth Lee' })).toBeVisible()
  await expect(v.getByRole('button', { name: 'Set as home' })).toHaveCount(0)
  await visitor.close()
})

test('landing: a big file that arrives slowly shows that it is being opened', async ({ page }) => {
  // A file that is still downloading from a cloud drive: half of it arrives, the rest only when the test says so
  await page.addInitScript(() => {
    const whole = Blob.prototype.stream
    Blob.prototype.stream = function (this: Blob) {
      const half = Math.floor(this.size / 2)
      const part = async (b: Blob) => new Uint8Array(await new Response(whole.call(b)).arrayBuffer())
      const [first, rest] = [this.slice(0, half), this.slice(half)]
      return new ReadableStream({
        async start(c) {
          c.enqueue(await part(first))
          await new Promise<void>((r) => window.addEventListener('rest-arrives', () => r(), { once: true }))
          c.enqueue(await part(rest))
          c.close()
        },
      }) as ReturnType<Blob['stream']>
    }
  })
  await page.goto('/')
  const card = page.locator('form', { hasText: 'Open a shared tree' })
  const zip = zipSync({ 'a.txt': new Uint8Array(1000) }, { level: 0 })

  // Between the choice and the file reaching the page, which is when a phone downloads it
  const chooser = page.waitForEvent('filechooser')
  await card.getByRole('button', { name: /Choose the pack file/ }).click()
  const picker = await chooser
  await expect(card.getByRole('status')).toContainText('Waiting for your file')
  await page.locator('form input[type=file]').dispatchEvent('cancel')
  await expect(card.getByRole('status')).toHaveCount(0)
  await picker.setFiles({ name: 'bettertree-pack-x.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })

  // While it is read
  await card.getByLabel('Passcode').fill('anything at all')
  await card.getByRole('button', { name: /Open file/ }).click()
  await expect(card.getByText('Reading file…')).toBeVisible()
  // Half the file is a quarter of the way: the other half of the bar is for opening it
  await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
  await expect(card.getByText('25%')).toBeVisible()
  await expect(card.getByText(/can take a few minutes/)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('rest-arrives')))
  await expect(card.getByRole('alert')).toContainText('not a BetterTree pack')
  await expect(card.getByRole('progressbar')).toHaveCount(0)

  // A pack that lost its name, given to the backup box, is recognised by what is in it
  await card.getByRole('button', { name: 'Remove file' }).click()
  const pack = zipSync({ 'abc123/manifest.json': new Uint8Array([1]) })
  await page.locator('label input[type=file]').setInputFiles({ name: 'from-aunt.zip', mimeType: 'application/zip', buffer: Buffer.from(pack) })
  await expect(card.getByText('from-aunt.zip')).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
})

test('a GEDCOM file opens, on its own or zipped with its pictures', async ({ page }) => {
  const ged = [
    '0 HEAD', '1 SOUR ExampleTree', '2 NAME Example Tree Maker', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8',
    '0 @I1@ INDI', '1 NAME Zoë /Fenwick/', '1 SEX F', '1 BIRT', '2 DATE ABT 1850', '2 PLAC Bath, Somerset, England', '1 DEAT', '2 DATE 4 MAR 1921', '1 FAMS @F1@', '1 OBJE', '2 FILE C:\\Pictures\\zoe.png', '2 TITL Zoë in 1900', '1 OBJE', '2 FILE C:\\Pictures\\deed.tif', '2 TITL Land deed',
    '0 @I2@ INDI', '1 NAME Abel /Fenwick/', '1 SEX M', '1 FAMC @F1@', '1 BIRT', '2 DATE 1880', '1 DEAT Y',
    '0 @F1@ FAM', '1 WIFE @I1@', '1 CHIL @I2@', '0 TRLR',
  ].join('\r\n')
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'fenwick.ged', mimeType: 'text/plain', buffer: Buffer.from(ged) })
  await expect(page.getByRole('heading', { name: /The Fenwick family/ })).toBeVisible()
  await page.waitForURL(/#\/$/)
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { level: 1, name: 'Zoë Fenwick' })).toBeVisible()
  await expect(page.getByText('abt. 1850').first()).toBeVisible()
  await page.goto('/#/review')
  await expect(page.getByText('Fix them in your family tree program')).toBeVisible()

  // With its picture, whose path is the one it had on the owner's computer
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  const zip = zipSync({ 'export/fenwick.ged': new TextEncoder().encode(ged), 'export/media/zoe.png': new Uint8Array(png), 'export/media/unused.png': new Uint8Array(png), 'export/media/deed.tif': new Uint8Array([73, 73, 42, 0]) })
  await page.goto('/#/import')
  await page.locator('label input[type=file]').setInputFiles({ name: 'fenwick.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })
  await page.waitForURL(/#\/$/)
  await openNav(page, 'Media')
  await expect(page.locator('main button img')).toHaveCount(1)
  // A scan in a format browsers cannot show is still there to download
  await page.getByRole('button', { name: /^Documents/ }).click()
  await expect(page.locator('main button', { hasText: 'Land deed' })).toBeVisible()
  await page.goto('/#/trees')
  await expect(page.getByText(/from Example Tree Maker/)).toHaveCount(2)
})

test('landing: a zip that is not a pack is refused with an explanation', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('form', { hasText: 'Open a shared tree' })
  await choosePack(page, 'holiday-photos.zip', zipSync({ 'a.txt': new Uint8Array([1]) }))
  await page.getByLabel('Passcode').fill('anything at all')
  await card.getByRole('button', { name: /Open file/ }).click()
  await expect(card.getByRole('alert')).toContainText('not a BetterTree pack')
  // Removing the file starts over, with nothing left of the attempt
  await card.getByRole('button', { name: 'Remove file' }).click()
  await expect(card.getByRole('button', { name: /Choose the pack file/ })).toBeVisible()
  await expect(card.getByRole('alert')).toHaveCount(0)
})

test('private and proof: the owner sees what they marked in RootsMagic, and a pack leaves the private part out', async ({ page, browser }) => {
  test.slow()
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  db.exec(HOUSEHOLD)
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) })
  await page.waitForURL(/#\/$/)

  // The owner's copy: a private fact and name with a lock, and the proof marks
  await page.goto('/#/person/2')
  await expect(page.getByRole('heading', { level: 1, name: 'Ruth Lee' })).toBeVisible()
  await expect(page.getByText('private name: Ru Lee')).toBeVisible()
  const divorce = page.getByRole('listitem').filter({ hasText: 'Divorce' })
  await expect(divorce.getByText('Private', { exact: true })).toBeVisible()
  await page.goto('/#/person/1')
  await expect(page.getByRole('listitem').filter({ hasText: '1900' }).getByText('Disputed')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: '1901' }).getByText('Proven')).toBeVisible()
  // The disproven birth is listed as such and is not his birth
  await expect(page.getByRole('heading', { name: 'Disproven' })).toBeVisible()
  await expect(page.getByText('14 Feb 1879')).toBeVisible()
  await expect(page.getByText('1880–1940')).toBeVisible()

  // The share dialog says what is private, and leaves it out unless asked
  await page.goto('/#/trees')
  await page.getByRole('button', { name: 'Create shareable pack' }).click()
  const include = page.getByLabel('Include what is marked private in RootsMagic')
  await expect(include).not.toBeChecked()
  await expect(page.getByText('1 fact and 1 alternate name will be left out of this pack.')).toBeVisible()
  const pass = 'maple river tuesday lantern'
  const pack = await makePack(page, pass)

  const visitor = await browser.newContext()
  const v = await visitor.newPage()
  await v.goto('/')
  await choosePack(v, pack.name, pack.bytes)
  await v.getByLabel('Passcode').fill(pass)
  await v.getByRole('button', { name: /Open file/ }).click()
  await expect(v.getByRole('heading', { name: /The Moss family/ })).toBeVisible({ timeout: 20_000 })
  await v.goto('/#/person/2')
  await expect(v.getByRole('heading', { level: 1, name: 'Ruth Lee' })).toBeVisible()
  await expect(v.getByText('also known as Ruth Moss')).toBeVisible()
  await expect(v.getByText('Ru Lee')).toHaveCount(0)
  await expect(v.getByText('Divorce')).toHaveCount(0)
  await visitor.close()
})

test('shared facts: a household census is on each person in it, with what the citation says', async ({ page }) => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  db.exec(HOUSEHOLD)
  db.exec(SHARED)
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) })
  await page.waitForURL(/#\/$/)

  // The census is Ivan's fact, and names who it is shared with, someone outside the tree included
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { level: 1, name: 'Ivan Moss Jr.' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'with Ruth Lee (Wife), Nell Moss (Daughter), Agnes Boyle (Boarder)' })).toContainText('Census')
  // An occupation with no date sits where RootsMagic sorts it
  await expect(page.getByRole('listitem').filter({ hasText: 'Undated' })).toContainText('Stonemason')
  // What the owner copied out of the record is under its source, folded away
  await page.getByText('What the record says').first().click()
  await expect(page.getByText('Moss, Ivan, head, 31, born Ontario').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /FamilySearch Family Tree/ })).toHaveAttribute('href', 'https://www.familysearch.org/tree/person/details/KWCJ-RN4')

  // The same census is in his daughter's story, as her part in it
  await page.goto('/#/person/5')
  const hers = page.getByRole('listitem').filter({ hasText: 'Census of Ivan Moss Jr.' })
  await expect(hers).toContainText('as Daughter')

  await page.goto('/#/facts?type=Census')
  await expect(page.getByText('Shared with Ruth Lee (Wife); Nell Moss (Daughter); Agnes Boyle (Boarder)')).toBeVisible()

  // Ottawa has the coordinates given in RootsMagic, so it is on the map with nothing sent anywhere
  let lookups = 0
  await page.route('**/nominatim.openstreetmap.org/**', (route) => {
    lookups++
    return route.abort()
  })
  await page.goto('/#/map')
  await expect(page.getByText('Ottawa, Carleton, Ontario, Canada').first()).toBeVisible()
  expect(lookups).toBe(0)
})

test('a backup added again takes over what was set up, and the smaller details of a file are shown', async ({ page }) => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  for (const part of [SCHEMA, HOUSEHOLD, SHARED, DETAILS]) db.exec(part)
  const file = { name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) }
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles(file)
  await page.waitForURL(/#\/$/)

  // The kind of an alternate name, and the web link kept with the person
  await page.goto('/#/person/2')
  await expect(page.getByText('also known as Ruth Moss (married name)')).toBeVisible()
  await page.getByRole('button', { name: 'Set as home' }).click()
  await expect(page.getByRole('button', { name: 'Set as home' })).toHaveCount(0)
  await page.goto('/#/person/1')
  await expect(page.getByRole('link', { name: 'Ivan at the archive' })).toHaveAttribute('href', 'https://example.org/people/ivan')

  // A source's own link is with the source
  await page.goto('/#/sources')
  await page.getByRole('button', { name: /1911 Census of Canada/ }).click()
  await expect(page.getByRole('link', { name: 'The census online' })).toHaveAttribute('href', 'https://example.org/census-1911')

  // A place's links are with the place, its cemetery's among them
  await page.goto('/#/map?place=1')
  await expect(page.getByRole('link', { name: 'Cemetery' })).toHaveAttribute('href', 'https://example.org/st-mary')

  // The tree list says which RootsMagic wrote the file, and has nothing to say about a tree read just now
  await page.goto('/#/trees')
  await expect(page.getByText(/from RootsMagic 12/)).toHaveCount(1)
  await expect(page.getByText(/Added before BetterTree read as much/)).toHaveCount(0)

  // A tree stored before the importer read as much says so, and its notice leads to where a backup is added
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('bettertree-trees')
        open.onerror = () => fail(open.error)
        open.onsuccess = () => {
          const store = open.result.transaction('trees', 'readwrite').objectStore('trees')
          const read = store.get('index')
          read.onsuccess = () => {
            const put = store.put((read.result as { importRules?: number }[]).map((meta) => ({ ...meta, importRules: undefined })), 'index')
            put.onsuccess = () => done()
            put.onerror = () => fail(put.error)
          }
        }
      }),
  )
  await page.reload()
  await expect(page.getByText(/Added before BetterTree read as much/)).toBeVisible()
  await page.getByRole('link', { name: 'Add the backup again' }).click()
  await expect(page).toHaveURL(/#\/import$/)

  // The same backup, added again: a second copy, which has the home person chosen on the first
  await page.locator('label input[type=file]').setInputFiles(file)
  await page.waitForURL(/#\/$/)
  await page.goto('/#/trees')
  await expect(page.getByText(/from RootsMagic 12/)).toHaveCount(2)
  await page.goto('/#/person/2')
  await expect(page.getByRole('heading', { level: 1, name: 'Ruth Lee' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Set as home' })).toHaveCount(0)
})

test('the fan chart draws a person with no country of their own where a child was born, striped, and says why', async ({ page }) => {
  // Ivan was born in Ottawa. His parents are in the file with no facts at all.
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  db.exec(`
    INSERT INTO PersonTable VALUES (50,0,0,''),(51,1,0,'');
    INSERT INTO NameTable VALUES (50,50,'Moss','Otto','','','',1),(51,51,'Reyes','Pilar','','','',1);
    INSERT INTO FamilyTable VALUES (50,50,51);
    INSERT INTO ChildTable VALUES (50,1,50,0,0,0);
  `)
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'moss.rmtree', mimeType: 'application/octet-stream', buffer: Buffer.from(db.export()) })
  await page.waitForURL(/#\/$/)
  await page.goto('/#/tree')
  await page.getByRole('button', { name: 'Fan chart' }).click()
  await expect(page.getByText(/^Striped: no country from their own facts/)).toBeVisible()
  // Ivan's block is his own country's colour; his mother's is a stripe pattern of it
  const ivan = page.getByRole('button', { name: /^Ivan Moss Jr\./ })
  const pilar = page.getByRole('button', { name: /^Pilar Reyes/ })
  await expect(ivan.locator('path')).toHaveAttribute('fill', /^var\(--series-/)
  await expect(pilar.locator('path')).toHaveAttribute('fill', /^url\(#hatch/)
  await expect(pilar).toHaveAttribute('aria-label', /Drawn as Canada, where their child Ivan Moss Jr\. was born \(Ottawa.*1880\)/)
  await pilar.click()
  const sheet = page.getByRole('group', { name: 'Selected: Pilar Reyes' })
  await expect(sheet).toContainText('Their own facts name no country. Drawn as Canada, where their child Ivan Moss Jr. was born')
  // The sheet is taller with the note, and the zoom buttons stay clear of it, on a phone too
  const sheetBox = (await sheet.boundingBox())!
  const fitBox = (await page.getByRole('button', { name: 'Fit whole tree' }).boundingBox())!
  expect(fitBox.y + fitBox.height <= sheetBox.y || fitBox.x >= sheetBox.x + sheetBox.width).toBe(true)
  // By century or sex nothing is striped, and the sheet has nothing to explain
  await page.getByRole('combobox').selectOption('century')
  await expect(pilar.locator('path')).not.toHaveAttribute('fill', /^url/)
  await expect(page.getByText(/^Striped:/)).toHaveCount(0)
  await expect(sheet).not.toContainText('Drawn as')
  // In the middle of the chart she is not drawn by country, so nothing is striped and nothing says she is
  await page.getByRole('combobox').selectOption('country')
  await sheet.getByRole('button', { name: 'Center here' }).click()
  await expect(page.getByText('Centered on Pilar Reyes')).toBeVisible()
  await page.getByRole('button', { name: 'Pilar Reyes, center of the chart' }).click()
  await expect(sheet).toBeVisible()
  await expect(sheet).not.toContainText('Drawn as')
  await expect(page.getByText(/^Striped:/)).toHaveCount(0)
})

test('a tree unlocked when trees were on the site says why a picture is missing', async ({ page, browser }) => {
  test.slow()
  await importBackupWithPhoto(page)
  await page.goto('/#/trees')
  await page.getByRole('button', { name: 'Create shareable pack' }).click()
  const pass = 'maple river tuesday lantern'
  const pack = await makePack(page, pass)

  const visitor = await browser.newContext()
  const v = await visitor.newPage()
  await v.goto('/')
  await choosePack(v, pack.name, pack.bytes)
  await v.getByLabel('Passcode').fill(pass)
  await v.getByRole('button', { name: /Open file/ }).click()
  await expect(v.getByRole('heading', { name: /The Moss family/ })).toBeVisible({ timeout: 20_000 })
  const notice = v.getByRole('region', { name: 'Pictures missing' })
  await openNav(v, 'Media')
  await expect(v.locator('main button img').first()).toBeVisible()
  await expect(notice).toHaveCount(0)

  // Such a tree has only the pictures its viewer had looked at
  await v.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('bettertree-media-v2')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('blobs', 'readwrite')
          tx.objectStore('blobs').clear()
          tx.oncomplete = () => (open.result.close(), resolve())
          tx.onerror = () => reject(tx.error)
        }
      }),
  )
  await v.reload()
  await expect(notice).toContainText('ask the person who shared this one to send you its pack file')
  await expect(v.locator('main button img')).toHaveCount(0)
  await notice.getByRole('button', { name: 'Hide this notice' }).click()
  await expect(notice).toHaveCount(0)
  await visitor.close()
})

/** What a download holds, as text */
async function downloaded(page: Page, click: () => Promise<void>) {
  const download = page.waitForEvent('download')
  await click()
  const d = await download
  return { name: d.suggestedFilename(), text: Buffer.concat(await (await d.createReadStream()).toArray()).toString('utf8') }
}

test('facts: one fact type can be listed and exported as a spreadsheet', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'Facts')
  await expect(page.getByRole('heading', { level: 1, name: 'Facts' })).toBeVisible()
  const list = page.getByRole('list', { name: 'Facts' })
  await expect(list.getByRole('listitem')).toHaveCount(5)

  // One fact type, kept in the URL so Back from a profile returns to it
  await page.getByLabel('Fact type').selectOption('Marriage')
  await expect(page).toHaveURL(/type=Marriage/)
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list.getByRole('listitem')).toContainText('Ivan Moss Jr. and Ruth Lee')
  await expect(list.getByRole('listitem')).toContainText('Religion: Roman Catholic')

  const exportButton = page.getByRole('button', { name: 'Export CSV' })
  const marriage = await downloaded(page, () => exportButton.click())
  expect(marriage.name).toBe('facts-marriage.csv')
  // A byte-order mark, so a spreadsheet reads accented names correctly
  expect(marriage.text.charCodeAt(0)).toBe(0xfeff)
  const [header, row, ...rest] = marriage.text.slice(1).trim().split('\r\n')
  expect(header).toBe('"Fact type","Person ID","Person","Partner ID","Partner","Born","Died","Date","Year","Sort date","Place","Place details","Description","Shared with","Sources","Proof","Private"')
  expect(row).toContain('"Marriage","1","Ivan Moss Jr.","2","Ruth Lee","1880","1940"')
  expect(row).toContain('"1905","19050503","Ottawa, Carleton, Ontario, Canada"')
  expect(row).toContain('"Religion: Roman Catholic"')
  expect(rest).toEqual([])

  // Notes are a column only when asked for
  await page.getByLabel('Include notes in the file').check()
  expect((await downloaded(page, () => exportButton.click())).text).toContain('"Private","Note"')

  // A hidden living person is in the file as nothing but the fact type
  await page.getByLabel('Fact type').selectOption('Birth')
  if ((page.viewportSize()?.width ?? 1280) < 1024) await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('button', { name: 'Hide living people' }).click()
  await page.keyboard.press('Escape')
  await expect(list.getByRole('listitem').filter({ hasText: 'Living person' })).toHaveCount(1)
  const births = (await downloaded(page, () => exportButton.click())).text
  expect(births).toContain('"Birth","","Living person"')
  expect(births).toContain('"Ivan Moss Jr."')
  expect(births).not.toContain('Tess')
  expect(births).not.toContain('1910')
})

test('census tracker: a grid of the censuses found and still to find, which exports', async ({ page }) => {
  await importFixture(page)
  await openNav(page, 'Census tracker')
  await expect(page.getByRole('heading', { level: 1, name: 'Census tracker' })).toBeVisible()
  // Ottawa puts the family in Canada, and both parents are cited to the 1911 census
  await expect(page.getByLabel('Country')).toHaveValue('Canada')
  const key = page.getByRole('list', { name: 'Key' })
  await expect(key).toContainText('Found 2')
  await expect(key).toContainText('To find 5')
  const row = (name: string) => page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) })
  await expect(row('Ivan Moss Jr.').getByRole('img', { name: '1911: found' })).toBeVisible()
  // Born in Ottawa in 1880 and died about 1940, so every other census in between is still to find
  for (const year of [1881, 1891, 1901, 1921, 1931]) await expect(row('Ivan Moss Jr.').getByRole('link', { name: `${year}: to find` })).toBeVisible()
  // The tree has no dates for Ruth, so nothing about her is a to-do
  await expect(row('Ruth Lee').getByRole('img', { name: '1911: found' })).toBeVisible()
  await expect(row('Ruth Lee').getByRole('link', { name: /to find/ })).toHaveCount(0)
  // A census to find opens a search for that person in that year
  await expect(row('Ivan Moss Jr.').getByRole('link', { name: '1881: to find' })).toHaveAttribute('href', /familysearch\.org\/search\/record\/results\?.*q\.surname=Moss.*q\.residencePlace=Canada&q\.residenceDate\.from=1881&q\.residenceDate\.to=1881$/)

  await page.getByLabel('Only people with a census to find').check()
  await expect(page).toHaveURL(/show=tofind/)
  await expect(row('Ruth Lee')).toHaveCount(0)
  await expect(row('Ivan Moss Jr.')).toHaveCount(1)

  // The file says in words what the grid shows in colour
  const file = await downloaded(page, () => page.getByRole('button', { name: 'Export CSV' }).click())
  expect(file.name).toBe('census-canada.csv')
  const lines = file.text.slice(1).trim().split('\r\n')
  expect(lines[0]).toBe('"Person ID","Person","Born","Died","1881","1891","1901","1911","1921","1931","Other censuses","Found","To find"')
  expect(lines[1]).toBe('"1","Ivan Moss Jr.","1880","1940","to find","to find","to find","found","to find","to find","","1","5"')
  expect(lines).toHaveLength(2)

  // The name leads to the profile, and Back returns to the same filtered grid
  await row('Ivan Moss Jr.').getByRole('link', { name: 'Ivan Moss Jr.', exact: true }).click()
  await expect(page).toHaveURL(/#\/person\/1/)
  await page.goBack()
  await expect(page.getByLabel('Only people with a census to find')).toBeChecked()
})

test('phones: the open menu covers the map, not the other way round', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone')
  await importFixture(page)
  await page.goto('/#/map')
  const zoom = page.locator('.leaflet-control-zoom')
  await expect(zoom).toBeVisible()
  await zoom.scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeVisible()
  // A map's own layers are numbered into the hundreds. They must stay inside the map, under the menu and its backdrop.
  const onTop = await zoom.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return top?.closest('aside') ? 'menu' : top?.closest('.leaflet-container') ? 'map' : 'backdrop'
  })
  expect(onTop).not.toBe('map')
})

test('review: the place spellings are one of the checks, so they can be found again', async ({ page }) => {
  await openSample(page)
  await page.goto('/#/review')
  await expect(page.getByRole('heading', { name: 'Review', level: 1 })).toBeVisible()
  // A list on a wide screen and a picker on a narrow one
  const picker = page.getByLabel('Check', { exact: true })
  if (await picker.isVisible()) await picker.selectOption('place-variant')
  else await page.locator('[data-checks]').getByRole('button', { name: /Place spelling variants/ }).click()
  await expect(page.getByText('1 locality is spelled more than one way.')).toBeVisible()
  await expect(page.getByText('Trois Rivieres, Quebec, Canada')).toBeVisible()
  // Only the places: no findings about people, and no "nothing left" in their place
  await expect(page.getByText('No citations')).toHaveCount(0)
  await expect(page.getByText('Nothing left')).toHaveCount(0)
})

test('landing: a shared tree starts with the pack file, and the passcode follows', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('form', { hasText: 'Open a shared tree' })
  await expect(card.getByText('Only have a passcode?')).toBeVisible()
  await expect(card.getByLabel('Passcode')).toHaveCount(0)
  await choosePack(page, 'bettertree-pack-x.zip', zipSync({ 'a.txt': new Uint8Array([1]) }))
  // The passcode field appears with the file, ready to type in
  await expect(card.getByLabel('Passcode')).toBeFocused()
  await card.getByRole('button', { name: 'Remove file' }).click()
  await expect(card.getByLabel('Passcode')).toHaveCount(0)
})

test('book: it can be about anyone, chosen on the page or from their profile', async ({ page }) => {
  await importFixture(page)
  await page.goto('/#/person/2')
  await page.getByRole('link', { name: 'Make a book' }).click()
  await expect(page).toHaveURL(/#\/book\/2$/)
  const about = page.getByRole('combobox', { name: 'Whose ancestors the book is about' })
  await expect(about).toHaveValue('Ruth Lee')
  await expect(page.locator('.book')).toContainText('Ancestors of Ruth Lee')
  // Leaving the field without choosing keeps the book as it was
  await about.fill('nobody by this name')
  await expect(page.getByText('Nobody matches “nobody by this name”')).toBeVisible()
  await about.press('Escape')
  await expect(about).toHaveValue('Ruth Lee')
  await about.fill('ivan')
  await page.getByRole('option', { name: /Ivan Moss Jr\./ }).click()
  await expect(about).toHaveValue('Ivan Moss Jr.')
  await expect(page.locator('.book')).toContainText('Ancestors of Ivan Moss Jr.')
  await page.goBack()
  await expect(about).toHaveValue('Ruth Lee')
})

test('review and timeline: Back from a profile returns to the same filters', async ({ page }) => {
  await openSample(page)
  await page.goto('/#/review')
  await expect(page.getByRole('heading', { name: 'Review', level: 1 })).toBeVisible()
  const picker = page.getByLabel('Check', { exact: true })
  if (await picker.isVisible()) await picker.selectOption({ index: 1 })
  else await page.locator('[data-checks] button').nth(1).click()
  await page.getByRole('button', { name: 'By person' }).click()
  await page.getByLabel('Show reviewed').click()
  await expect(page).toHaveURL(/rule=[\w-]+&group=person&show=reviewed/)
  const url = page.url()
  await page.locator('main a[href*="#/person/"]').first().click()
  await expect(page).toHaveURL(/#\/person\//)
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(page.getByRole('button', { name: 'By person' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Show reviewed')).toBeChecked()
  // The menu's link opens the page afresh, the tick included
  await openNav(page, 'Review')
  await expect(page).toHaveURL(/#\/review$/)
  await expect(page.getByLabel('Show reviewed')).not.toBeChecked()

  await page.goto('/#/timeline')
  await page.getByRole('button', { name: 'Everyone' }).click()
  // Changed back to back: neither change may drop the other
  await page.evaluate(() => {
    for (const label of ['Epidemic', 'Technology']) [...document.querySelectorAll<HTMLButtonElement>('main button')].find((b) => b.textContent === label)!.click()
  })
  const on = (name: string) => expect(page.getByRole('button', { name, exact: true }))
  await on('Technology').toHaveAttribute('aria-pressed', 'true')
  await on('Epidemic').toHaveAttribute('aria-pressed', 'false')
  await page.locator('main li a').first().click()
  await expect(page).toHaveURL(/#\/person\//)
  await page.goBack()
  await on('Everyone').toHaveAttribute('aria-pressed', 'true')
  await on('Technology').toHaveAttribute('aria-pressed', 'true')
  await on('Epidemic').toHaveAttribute('aria-pressed', 'false')
  // All of them off is a choice too, not the usual three
  for (const name of ['War & conflict', 'Migration', 'Technology']) await page.getByRole('button', { name, exact: true }).click()
  await expect(page).toHaveURL(/events=none/)
  await expect(page.getByText('Turn on a category above')).toBeVisible()
})

test('map: playing through the years can be paused and carried on', async ({ page }) => {
  await openSample(page)
  await page.goto('/#/map')
  const year = page.getByLabel('Show events up to this year')
  const first = Number(await year.getAttribute('min'))
  await page.getByRole('button', { name: 'Play through time' }).click()
  await expect.poll(async () => Number(await year.inputValue())).toBeGreaterThan(first)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  const paused = Number(await year.inputValue())
  expect(paused).toBeLessThan(Number(await year.getAttribute('max')))
  await page.waitForTimeout(700)
  expect(Number(await year.inputValue())).toBe(paused)
  await page.getByRole('button', { name: 'Play through time' }).click()
  await expect.poll(async () => Number(await year.inputValue())).toBeGreaterThan(paused)
})

test('phones: the map stays inside the margins and the tree shows there are grandparents', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone')
  await openSample(page)
  await page.goto('/#/map')
  const width = page.viewportSize()!.width
  const map = (await page.locator('.leaflet-container').boundingBox())!
  expect(map.x + map.width).toBeLessThanOrEqual(width - 15)
  await page.goto('/#/tree')
  await expect(page.locator('.tree-node').first()).toBeVisible()
  // Cut off at the left edge of the chart, but in view: that is what says the tree goes on
  const chart = (await page.getByRole('group', { name: /^Family tree\./ }).boundingBox())!
  const cards = await page.locator('.tree-node > rect:first-child').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right })))
  expect(cards.some((c) => c.left < chart.x && c.right > chart.x + 15)).toBe(true)
})

test('trees: removing one can be called off', async ({ page }) => {
  await openSample(page)
  await page.goto('/#/trees')
  await page.getByTitle('Remove from this device').click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0)
  await expect(page.getByText('Sample family (made up)').filter({ visible: true }).first()).toBeVisible()
})

test('census tracker: the years stay in view, and Back returns to the same place in the grid', async ({ page }) => {
  await openSample(page)
  await page.goto('/#/census?scope=all')
  const grid = page.getByRole('group', { name: 'Censuses by person' })
  const year = grid.getByRole('columnheader', { name: '1900' })
  await expect(year).toBeVisible()
  await grid.evaluate((el) => el.scrollTo(0, 900))
  const inView = async () => (await year.boundingBox())!.y - (await grid.boundingBox())!.y
  expect(await inView()).toBeGreaterThanOrEqual(0)
  expect(await inView()).toBeLessThan(20)
  // With the page itself scrolled to its end too
  await page.locator('main').evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await expect(year).toBeInViewport()
  await grid.locator('tbody a[href*="#/person/"]').nth(25).click()
  await expect(page).toHaveURL(/#\/person\//)
  await page.goBack()
  await expect(grid).toBeVisible()
  await expect.poll(() => grid.evaluate((el) => el.scrollTop)).toBeGreaterThan(500)
})

test('facts: a search narrows the list and the file, and its columns line up', async ({ page }, testInfo) => {
  await openSample(page)
  await page.goto('/#/facts')
  const list = page.getByRole('list', { name: 'Facts' })
  await expect(list.getByRole('listitem').first()).toBeVisible()
  const total = await list.getByRole('listitem').count()
  await page.getByLabel('Search facts').pressSequentially('haugen bergen')
  await expect(page).toHaveURL(/q=haugen\+bergen/)
  await expect(page.getByText(/^\d+ facts? matching “haugen bergen”/)).toBeVisible()
  const items = list.getByRole('listitem')
  expect(await items.count()).toBeLessThan(total)
  for (const text of await items.allInnerTexts()) expect(text).toMatch(/haugen[^]*bergen/i)
  const file = await downloaded(page, () => page.getByRole('button', { name: 'Export CSV' }).click())
  expect(file.text.slice(1).trim().split('\r\n')).toHaveLength((await items.count()) + 1)
  if (testInfo.project.name === 'phone') return
  const lefts = await items.evaluateAll((els) => els.map((el) => Math.round(el.children[3].getBoundingClientRect().left)))
  expect(new Set(lefts).size).toBe(1)
})

test('review: findings that rest on one date are shown together', async ({ page }) => {
  await openSample(page)
  await page.goto('/#/review')
  const group = page.getByRole('region', { name: /rest on one death date/ })
  await expect(group).toHaveCount(1)
  await expect(group.getByText('Liv Haugen').first()).toBeVisible()
  await group.getByRole('button', { name: /^Mark all \d+ reviewed$/ }).click()
  await expect(group).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('for Liv Haugen as reviewed')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(group).toHaveCount(1)
})

test('book: the cover wording can be changed, is kept for that person, and cleared goes back to the usual', async ({ page }) => {
  await importFixture(page)
  await page.goto('/#/book/1')
  const cover = page.locator('.book section').first()
  await expect(cover.getByRole('heading')).toHaveText('The Moss Family')
  await page.getByLabel('Cover title').fill('Ottawa Beginnings')
  await page.getByLabel('Line under the title').fill('For the 2027 reunion')
  await expect(cover.getByRole('heading')).toHaveText('Ottawa Beginnings')
  await expect(cover).toContainText('For the 2027 reunion')
  await page.reload()
  await expect(cover.getByRole('heading')).toHaveText('Ottawa Beginnings')
  // Another person's book has its own cover
  await page.goto('/#/book/2')
  await expect(cover.getByRole('heading')).toHaveText('The Lee Family')
  await page.goto('/#/book/1')
  await page.getByLabel('Cover title').fill('')
  await expect(cover.getByRole('heading')).toHaveText('The Moss Family')
  // Someone left out of the book as living is not named on its cover, or mentioned as such
  await page.goto('/#/book/3')
  await expect(cover).toContainText('4 generations of ancestors')
  await expect(cover).not.toContainText('living person')
})

test('map: leaving in the middle of a zoom raises no error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openSample(page)
  for (let i = 0; i < 3; i++) {
    await page.goto('/#/map')
    await page.locator('.leaflet-container').waitFor()
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await page.goto('/#/people')
    await page.waitForTimeout(400)
  }
  expect(errors).toEqual([])
})

test('records of Indigenous nations: what each shows, the line of proof and the nations today', async ({ page }) => {
  const ged = [
    '0 HEAD', '1 CHAR UTF-8',
    '0 @I1@ INDI', '1 NAME Nell /Ashdown/', '1 SEX F', '1 BIRT', '2 DATE 1930', '1 FAMC @F1@',
    '0 @I2@ INDI', '1 NAME Roy /Ashdown/', '1 SEX M', '1 BIRT', '2 DATE 1895', '1 DEAT', '2 DATE 1970', '1 FAMS @F1@', '1 SOUR @S1@', '1 SOUR @S2@', '1 SOUR @S3@',
    '0 @F1@ FAM', '1 HUSB @I2@', '1 CHIL @I1@',
    '0 @S1@ SOUR', '1 TITL Choctaw by Blood enrollment cards', '0 @S2@ SOUR', '1 TITL Applications for Identification as Mississippi Choctaw', '0 @S3@ SOUR', '1 TITL Marriages in Choctaw County', '0 TRLR',
  ].join('\n')
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'ashdown.ged', mimeType: 'text/plain', buffer: Buffer.from(ged) })
  await page.waitForURL(/#\/$/)
  await page.goto('/#/person/2')
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Records of Indigenous nations' }) })
  await expect(card.getByText('By blood', { exact: true })).toBeVisible()
  await expect(card.getByText('Shows what the family claimed.')).toBeVisible()
  await expect(card.getByText('Marriages in Choctaw County')).toHaveCount(0)
  await expect(card.getByRole('link', { name: 'Choctaw Nation of Oklahoma' })).toHaveAttribute('href', /choctawnation\.com/)
  await expect(card.getByRole('link', { name: 'Mississippi Band of Choctaw Indians' })).toBeVisible()
  await card.getByText('Line of proof to the home person').click()
  await expect(card.getByRole('list', { name: 'Line of proof' }).locator('> li')).toHaveCount(2)
  await page.goto('/#/person/1')
  await expect(page.getByRole('heading', { name: 'Nell Ashdown' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Records of Indigenous nations' })).toHaveCount(0)
})

test('societies: service on record, leads kept apart, and the line of proof', async ({ page }) => {
  const people = [
    [1, 'Nell /Ashdown/', 'F', '1950 1', ''],
    [2, 'Roy /Ashdown/', 'M', '1915 1', '1 DEAT\n2 DATE 1990'],
    [3, 'Hugh /Ashdown/', 'M', '1870', '1 DEAT\n2 DATE 1940'],
    [4, 'Silas /Ashdown/', 'M', '1810', '1 DEAT\n2 DATE 1880'],
    [5, 'Jonas /Ashdown/', 'M', '1752', '1 DEAT\n2 DATE 1830\n1 EVEN Private, militia\n2 TYPE Military\n2 DATE 1777\n2 PLAC Albany, New York, USA\n2 SOUR @S1@'],
    [6, 'Abel /Ashdown/', 'M', '1725', '1 DEAT\n2 DATE 1799\n1 RESI\n2 DATE 1774\n2 PLAC Albany, New York, USA'],
  ] as const
  const ged = [
    '0 HEAD', '1 CHAR UTF-8',
    ...people.flatMap(([id, name, sex, born, rest]) => [`0 @I${id}@ INDI`, `1 NAME ${name}`, `1 SEX ${sex}`, '1 BIRT', `2 DATE ${born.split(' ')[0]}`, ...(born.includes(' ') ? ['2 SOUR @S2@'] : []), ...(rest ? [rest] : []), ...(id < 6 ? [`1 FAMC @F${id}@`] : []), ...(id > 1 ? [`1 FAMS @F${id - 1}@`] : [])]),
    ...[1, 2, 3, 4, 5].flatMap((f) => [`0 @F${f}@ FAM`, `1 HUSB @I${f + 1}@`, `1 CHIL @I${f}@`]),
    '0 @S1@ SOUR', '1 TITL Compiled Revolutionary War Military Service Records', '0 @S2@ SOUR', '1 TITL County birth register', '0 TRLR',
  ].join('\n')
  await page.goto('/')
  await page.locator('label input[type=file]').setInputFiles({ name: 'ashdown.ged', mimeType: 'text/plain', buffer: Buffer.from(ged) })
  await page.waitForURL(/#\/$/)
  await openNav(page, 'Lineage societies')
  const war = page.locator('section', { has: page.getByRole('heading', { name: 'American Revolution, 1775 to 1783' }) })
  await expect(war.getByRole('link', { name: 'Jonas Ashdown' })).toBeVisible()
  await expect(war.getByText('Private, militia')).toBeVisible()
  // Someone who was only alive then waits in a closed list
  await expect(war.getByRole('link', { name: 'Abel Ashdown' })).toBeHidden()
  await war.getByText('Worth researching (1)').click()
  await expect(war.getByRole('link', { name: 'Abel Ashdown' })).toBeVisible()
  await war.getByRole('button', { name: 'Line of proof' }).first().click()
  const line = war.getByRole('list', { name: 'Line of proof' })
  await expect(line.locator('> li')).toHaveCount(5)
  await expect(line.locator('> li').first()).toContainText('County birth register')
  await expect(line.locator('> li').last()).toContainText('No source')
  await expect(war.getByText(/2 of 13 births, marriages and deaths/)).toBeVisible()
  const download = page.waitForEvent('download')
  await war.getByRole('button', { name: 'Export CSV' }).click()
  expect((await download).suggestedFilename()).toBe('line-of-proof.csv')
  // Back from a profile finds the line still open
  await line.getByRole('link', { name: 'Hugh Ashdown' }).click()
  await page.goBack()
  await expect(line).toBeVisible()
  // The same proof is offered on a direct line between two people
  await page.goto('/#/related?a=1&b=5')
  await page.getByText('How well is this line proved?').click()
  await expect(page.getByRole('list', { name: 'Line of proof' }).locator('> li')).toHaveCount(5)
})

test('related: the line between two people, chosen on the page or from a profile', async ({ page }) => {
  await openSample(page)
  await openNav(page, 'How are we related?')
  await expect(page.getByText(/Choose a second person to see how they are related to/)).toBeVisible()
  const first = page.getByRole('combobox', { name: 'First person' })
  const second = page.getByRole('combobox', { name: 'Second person' })
  const home = await first.inputValue()
  // Someone from a profile: the page opens on the home person and them
  await page.goto('/#/person/4')
  await page.locator('main').getByRole('link', { name: 'Grandfather · see how' }).click()
  await expect(first).toHaveValue(home)
  const other = await second.inputValue()
  expect(other).not.toBe(home)
  const main = page.locator('main')
  await expect(main.getByText(`To ${home}, ${other} is`)).toBeVisible()
  await expect(main.getByRole('listitem').last()).toContainText(other)
  // Swapped, the other one comes first
  await page.getByRole('button', { name: 'Swap' }).click()
  await expect(main.getByText(`To ${other}, ${home} is`)).toBeVisible()
  await expect(first).toHaveValue(other)
  // The address holds the pair, and Back from a profile returns to it
  await main.getByRole('listitem').last().getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1, name: home })).toBeVisible()
  await page.goBack()
  await expect(second).toHaveValue(home)
})
