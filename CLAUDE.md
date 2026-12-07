# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

BetterTree is a client-only React app for exploring RootsMagic family trees. It has no backend: a dropped `.rmbackup` is parsed in a Web Worker, normalized into `TreeData`, and stored in IndexedDB. Every page reads from that one in-memory object.

## Commands

```sh
npm run dev                                   # Vite dev server
npm test                                      # vitest (src/**/*.test.ts)
npx vitest run src/lib/__tests__/tree.test.ts # single file
npx vitest run -t "names collateral lines"    # single test by name
npm run typecheck                             # tsc -b
npm run lint                                  # oxlint
npm run build                                 # static build to dist/ (relative base, HashRouter)
```

## Architecture

- **Import pipeline**: `workers/import.worker.ts` unzips the backup (fflate), opens the `.rmtree` SQLite database with sql.js, calls `lib/rmimport.ts` to build `TreeData` (`lib/model.ts`), and saves the tree plus media blobs through `lib/storage.ts`.
- **State**: `state/TreeContext.tsx` loads the tree from IndexedDB and holds the derived app-wide state: quality issues, completeness, the home person, theme, the "hide living" mask (`displayName`/`isHidden`), and the geocoding runner, which provides `coords` and `countryOf`. Pages under `src/pages/` are lazy-loaded and use `useLoadedTree()`.
- **Pure logic** in `src/lib/` has no React dependency and is unit-tested with fictional fixtures (`__tests__/fixtures.ts`, `TreeBuilder`):
  - `rmdate.ts` decodes RootsMagic dates. `earliest`/`latest` give conservative bounds so imprecise dates don't raise false alarms.
  - `tree.ts` holds graph helpers and the relationship namer.
  - `quality.ts` contains the review rules (`RULES`), place-variant grouping and completeness.
  - `stats.ts` covers correlation, regression, per-person features, heritage and naming patterns.
  - `places.ts` infers countries and builds `placeKey`, which collapses spelling variants.
- **External services** (all free and keyless): Nominatim (`lib/geocode.ts`, at most 1 request per second, cached in IndexedDB, opt-in from the Map page), Wikipedia REST (`lib/wiki.ts`, on demand), OSM tiles (`components/MapBits.tsx`), and outbound research links (`lib/external.ts`). Only place names or surnames may be sent. Never send people's names, dates or IDs.

## RootsMagic format gotchas

- `.rmbackup` is a zip containing `<name>.rmtree` (SQLite) and `media/<HASH>.<ext>`. `HASH` is the upper-case MD5 of `MultimediaTable.MediaPath + "\" + MediaFile` (UTF-8). That is how `Media.blobKey` is computed.
- Many columns are declared `COLLATE RMNOCASE`. sql.js can't register it, so any `ORDER BY`, comparison or `WHERE` on those columns fails with "no such collation sequence". Importer queries select raw columns only, and sorting and filtering happen in JS. sql.js also can't *create* tables with that collation, so test fixtures use plain columns.
- Dates: `D.+YYYYMMDD..+YYYYMMDD..`. Index 1 is the modifier (B/A/-/…), index 12 is the qualifier (A/C=about, E, L), and `T…` means free text (often French or Spanish month names).
- Owner types: `EventTable.OwnerType` is 0 for a person and 1 for a family. `CitationLinkTable.OwnerType` is 0 person, 1 family, 2 event, 7 name (map through `NameTable.OwnerID`). `MediaLinkTable.OwnerType` is 0 person, 1 family, 2 event, 4 citation. `URLTable.OwnerType` 4 means a citation. `PlaceTable.PlaceType` 0 is a place and 1 is a site/cemetery. The root person comes from `<RootPerson>` in `ConfigTable` (RecType 1).

## Conventions

- Theme tokens are CSS variables in `src/index.css` (dark is the default; light uses `[data-theme='light']`), exposed as Tailwind colors (`bg-surface`, `text-muted`, `text-accent-strong`, …). Chart colors come from `--series-1..8`, a palette validated for colorblind separation in both themes. Keep that slot order. Use at most 3 series for overlapping marks such as scatter points or map lines, fold extras into "Other", and pair status colors with an icon and label.
- Respect `isHidden(p)` and `displayName(p)` wherever a person's name, photo or dates are shown.
- Family data (`artifacts/`, `*.rmbackup`, `*.rmtree`) is git-ignored and must never be committed, used in fixtures, or copied into the repo.
