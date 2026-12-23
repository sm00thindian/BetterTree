# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

BetterTree is a client-only React app for exploring RootsMagic family trees. It has no backend: a dropped `.rmbackup` is parsed in a Web Worker, normalized into `TreeData`, and stored in IndexedDB. A device can hold several trees; every page reads the active one from memory. Trees are shared as passcode-encrypted packs, either sent as a zip file and opened in the app or published on a static GitHub Pages site.

## Commands

```sh
npm run dev                                   # Vite dev server
npm test                                      # vitest (src/**/*.test.ts)
npx vitest run src/lib/__tests__/tree.test.ts # single file
npx vitest run -t "names collateral lines"    # single test by name
npm run typecheck                             # tsc -b
npm run lint                                  # oxlint
npm run build                                 # static build to dist/ (relative base, HashRouter)
npm run test:e2e                              # Playwright (desktop + phone) against system Chrome
npm run deploy -- <pack.zip>                  # publish site + packs to the gh-pages branch
```

## Architecture

- **Import pipeline**: `workers/import.worker.ts` unzips the backup (fflate), opens the `.rmtree` SQLite database with sql.js, calls `lib/rmimport.ts` to build `TreeData` (`lib/model.ts`), and saves the tree plus media blobs through `lib/storage.ts`.
- **Storage** (`lib/storage.ts`): a tree index plus `tree:<id>` entries; media blobs keyed `<treeId>/<key>`; thumbnails are `t_<key>`. Per-tree prefs use `home:<id>`, `reviewed:<id>`, `shared:<id>`, `setup:<id>`, `recent:<id>`, `dna:<id>` and `mediakind:<id>`; remove them in `removeTree` when adding more.
- **Packs** (`lib/pack.ts`): `trees/<id>/manifest.json` (salt, iterations, encrypted check), `tree.bin` (AES-GCM of gzipped JSON), `m/<n>.bin` and `t/<n>.bin`. `trees/index.json` lists ids, and unlocking tries the passcode against each manifest. Published media is fetched lazily, decrypted, and cached. A pack sent as a file is opened with `openPackFile`, which decrypts all media into IndexedDB up front in batches; such a tree is stored with source `published` and no key. `createPack`'s `media` option (`full`, `previews`, `none`) controls size; with `previews` the thumbnail stands in as `blobKey`. `scripts/deploy.mjs` keeps packs in git-ignored `published/` and force-pushes `dist/` to `gh-pages`, so encrypted data never enters `main` history.
- **Media context**: `Media.links` keeps the RootsMagic link targets, and `category` is portrait/record/document/other. Record images usually hang off citations (MediaLinkTable OwnerType 4), but many trees attach scans straight to a person, so `lib/mediakind.ts` `applyMediaRules` also reads the caption, the dates and what the image is attached to. A record carries `recordOf` (Baptism, Census…) and a gravestone photo carries `gravestone`. The rules run at import and again on every open (`TreeContext` `open`), so stored trees and published packs pick up rule changes without being re-made. A viewer's own choice (`mediakind:<id>`, the “Filed as” control) is laid over the stored tree with `withChoices` and marked `chosen`, which is how it travels in a pack. `components/MediaViewer.tsx` `describeMedia` turns links into the “what is this and why is it here” text. Avatars use only `isPortrait` media: a photo that is not a gravestone.
- **Media URLs**: every media object URL comes from `urlFor` in `state/TreeContext.tsx`. Only pictures and PDFs keep their type; anything else is re-typed so the URL can only download, because a blob page runs on the app's origin. Saved web pages are shown from text (`useMediaHtml`) in a sandboxed `srcDoc` frame. Never create a `text/html` object URL or widen `OPENABLE_TYPES` without that in mind. `MEDIA_MIME` in `lib/rmimport.ts` is the one extension table.
- **Sample family**: `data/sampleTree.ts` `buildSampleTree` makes a fictional tree (id `SAMPLE_TREE_ID`) from name lists and a fixed pseudo-random sequence, with real places that carry their coordinates and a few planted mistakes for the Review page. The landing page loads it lazily and saves it like an imported tree; `SetupChecklist` shows a “made up” note in place of the checklist. `docs/*.png` in the README are screenshots of it. It is the only family that may appear in screenshots or posts.
- **State**: `state/TreeContext.tsx` loads the tree from IndexedDB and holds the derived app-wide state: quality issues, completeness, the home person, theme, the "hide living" mask (`displayName`/`isHidden`), and the geocoding runner, which provides `coords` and `countryOf`. Pages under `src/pages/` are lazy-loaded and use `useLoadedTree()`.
- **Pure logic** in `src/lib/` has no React dependency and is unit-tested with fictional fixtures (`__tests__/fixtures.ts`, `TreeBuilder`):
  - `rmdate.ts` decodes RootsMagic dates. `earliest`/`latest` give conservative bounds so imprecise dates don't raise false alarms.
  - `tree.ts` holds graph helpers and the relationship namer.
  - `quality.ts` contains the review rules (`RULES`), place-variant grouping and completeness.
  - `stats.ts` covers correlation, regression, per-person features, heritage and naming patterns.
  - `places.ts` infers countries and builds `placeKey`, which collapses spelling variants.
  - `heritage.ts` reads cultural groups from facts (`personGroups`, custom fact names included), reads what records say of a person (`recordEvidence`: an Indigenous record collection by its source title, or a citation's own text saying what people they belong to, as in “Catherine Annennontak huronne”, “of Scottish descent” or “Tribe: Chippewa”), and splits ancestry into shares by line (`lineShares`, also behind the country breakdown). Groups come only from what the tree records: never infer one from a name, place or DNA, never compute blood fractions, and keep record evidence separate (`fromRecords`, hatched, off until the viewer turns it on). Citation text counts only as wording that describes a person (`WORDINGS`) and only right after that person's own given name, with nothing between but the rest of their name and linking words (`describedAs`), because most nation names are also places and one record is often cited for several people. The group is whatever the record says, for any people: `NATION_NAMES` is the only list, there because a nation's name cannot be told from a place by its shape, and names that are also a city (`PLACE_LIKE`) need wording that cannot mean the city. A record's group is Indigenous only when the record says so (`RecordEvidence.indigenous`). `indigenousLand` describes a place by its name and is never used to decide who a person was. `heritageConnections` decides which `peoples`-tagged history entries (`data/history.ts`) a person or chart sees; those entries never show by country alone. A DNA estimate is only what the viewer types in (`DnaEstimateCard`), stays on the device and never goes into a pack.
- **External services** (all free and keyless): Nominatim (`lib/geocode.ts`, at most 1 request per second, cached in IndexedDB, opt-in from the Map page; `locatablePlaces` says which places count; a place written too briefly to name a country, such as “Odessa”, is looked up as the fuller place its own people or their close family have in the tree, `placesByContext` in `lib/places.ts`, because the service answers a bare name with the best-known town of that name anywhere), Wikipedia REST (`lib/wiki.ts`, on demand), Wikidata SPARQL (`lib/localhistory.ts`, place QIDs and years only), OSM tiles (`components/MapBits.tsx`), and outbound research links (`lib/external.ts`). Only place names or surnames may be sent. Never send people's names, dates or IDs.

## RootsMagic format gotchas

- `.rmbackup` is a zip containing `<name>.rmtree` (SQLite) and `media/<HASH>.<ext>`. `HASH` is the upper-case MD5 of `MultimediaTable.MediaPath + "\" + MediaFile` (UTF-8). That is how `Media.blobKey` is computed.
- Many columns are declared `COLLATE RMNOCASE`. sql.js can't register it, so any `ORDER BY`, comparison or `WHERE` on those columns fails with "no such collation sequence". Importer queries select raw columns only, and sorting and filtering happen in JS. sql.js also can't *create* tables with that collation, so test fixtures use plain columns.
- Dates: `D.+YYYYMMDD..+YYYYMMDD..`. Index 1 is the modifier (B/A/-/…), index 12 is the qualifier (A/C=about, E, L), and `T…` means free text (often French or Spanish month names).
- Owner types: `EventTable.OwnerType` is 0 for a person and 1 for a family. `CitationLinkTable.OwnerType` is 0 person, 1 family, 2 event, 7 name (map through `NameTable.OwnerID`). `MediaLinkTable.OwnerType` is 0 person, 1 family, 2 event, 4 citation. `URLTable.OwnerType` 4 means a citation. `PlaceTable.PlaceType` 0 is a place and 1 is a site/cemetery. The root person comes from `<RootPerson>` in `ConfigTable` (RecType 1).

## Conventions

- Theme tokens are CSS variables in `src/index.css` (dark is the default; light uses `[data-theme='light']`), exposed as Tailwind colors (`bg-surface`, `text-muted`, `text-accent-strong`, …). Chart colors come from `--series-1..8`, a palette validated for colorblind separation in both themes. Keep that slot order. Use at most 3 series for overlapping marks such as scatter points or map lines, fold extras into "Other", and pair status colors with an icon and label.
- Respect `isHidden(p)` and `displayName(p)` wherever a person's name, photo or dates are shown. Use `isMediaHidden(m)` for any photo or record, since one item can show several people; `primaryImageKey` takes it as `skip`.
- Family data (`artifacts/`, `*.rmbackup`, `*.rmtree`) and packs (`published/`) are git-ignored and must never be committed, used in fixtures, or copied into the repo. The repo is public.
- The sidebar and the search palette share `components/nav.ts`. A nav label is also its page's `PageHeader` title, which names the browser tab; pages without a `PageHeader` call `useDocumentTitle`. List filters live in the URL so Back restores them.
- Home Screen shortcut: `public/manifest.webmanifest` plus the `apple-*` tags in `index.html`. There is no service worker, so the app is not offline-capable. `lib/install.ts` captures Android's install event from `main.tsx`; `components/InstallHint.tsx` shows on phones and tablets only. Icons and `og.png` are generated art from the logo and a fictional tree, never real data.
- Feedback: `components/FeedbackLink.tsx` opens a `mailto:` built by `lib/feedback.ts` with the page's nav label and the browser only, never a path, name or ID. The address comes from `VITE_FEEDBACK_EMAIL` in the git-ignored `.env.local` and must not be committed; without it the link opens GitHub issues.
- Licensing: the project is Apache-2.0 (`LICENSE`, `NOTICE`). `scripts/notices.mjs` runs at the end of `npm run build` and writes every production dependency's license text to `dist/THIRD-PARTY-LICENSES.txt`, which the landing page links to. `react-leaflet` is Hippocratic-2.1; check the license of any new dependency before adding it.
- Keep render functions pure: use `TODAY`/`THIS_YEAR` from `lib/now.ts` instead of `new Date()`.
