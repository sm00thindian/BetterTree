# BetterTree

A modern, private explorer for **RootsMagic** family trees. Drop in a `.rmbackup` and get interactive trees, migration maps, life stories set in historical context, cross-generation insights, and a data-quality review, all without RootsMagic or Ancestry.

Everything runs in your browser. The backup is parsed in a Web Worker and stored in IndexedDB on your device. It is never uploaded.

## Features

| Area | What you get |
| --- | --- |
| **Overview** | Key numbers, births by decade, top surnames, documented heritage, “on this day” anniversaries, and tree health |
| **Family tree** | A pan/zoom hourglass (ancestors left, descendants right, with spouses and siblings) and a fan chart colored by country, birth century or sex |
| **People** | Search, filter (surname, century, direct ancestors, has issues, possibly living), relationship to the home person, completeness, CSV export |
| **Person profile** | Life-story timeline that combines personal events, family events and historical context; a map of the life; family; sources and record links; surname origin; research links |
| **Map** | Places sized by activity, parent-to-child migration arcs, and the family’s “center of gravity” drifting over time, with a time-lapse slider |
| **Timeline** | Lifelines of ancestors against wars, epidemics, migrations and more |
| **Insights** | *Social*: lifespan, child mortality, family size, parental and marriage ages, seasonality, occupations, military service. *Culture*: paper-trail heritage, birth country by century, surnames through time, naming traditions, record languages, religion. *Geography*: cross-border lives and lifetime distance. *Correlations*: Pearson matrix and a scatter explorer with a trend line |
| **Review** | Impossible or implausible dates, posthumous births, very young or old parents, possible duplicates, unsourced people, end-of-line ancestors, and place-name spelling variants. Mark findings reviewed and export a to-do list |
| **Media & Sources** | Photo gallery from the backup, and sources ranked by how many people they support |

Midnight (dark) and Daylight (light) themes are included. **Hide living people** masks names and photos of possibly living people for screen sharing.

## Free integrations

All are optional, keyless and called only from your browser:

- **OpenStreetMap tiles** for maps.
- **OpenStreetMap Nominatim** to locate places. It runs only when you click *Locate places*, makes 1 request per second, and caches the results. Only place names are sent.
- **Wikipedia REST API** for place descriptions and surname origins, on demand. Only the place name or surname is sent.
- **Research deep links** to FamilySearch, Find a Grave, WikiTree and the Library of Congress’s Chronicling America. Nothing is sent until you click a link.

Historical context comes from a curated dataset bundled with the app (`src/data/history.ts`).

## Getting started

```sh
npm install
npm run dev          # http://localhost:5173
```

In RootsMagic, use **File → Backup** to create a `.rmbackup`, then drop it on the import screen. A bare `.rmtree` file also works, but without photos.

```sh
npm test             # unit tests (vitest)
npm run typecheck    # tsc -b
npm run lint         # oxlint
npm run build        # static site in dist/
```

## Privacy

- Family data files (`*.rmbackup`, `*.rmtree`, `artifacts/`) are git-ignored. Never commit them.
- Imported data lives in the browser’s IndexedDB for this site. To delete it, go to *Import new backup* and choose *Remove imported tree from this browser*.

## Tech

React 19, TypeScript, Vite, Tailwind CSS v4, sql.js (SQLite in WebAssembly), fflate, d3-hierarchy and d3-zoom, Recharts, Leaflet, idb-keyval.
