# BetterTree

**Your ancestors crossed oceans. They shouldn’t be stuck behind a paywall.**

BetterTree is a free, private explorer for the family tree you already have, whether you keep it in **RootsMagic**, on **Ancestry** or in another genealogy program. Drop in the file and get interactive trees, migration maps, life stories set in historical context, cross-generation insights, and a data-quality review. No account, no trial, no “unlock this ancestor.”

It is also for the relatives who don’t do genealogy. You could always send them the GEDCOM file. They could always not open it. Now you can send a tree they can explore.

It opens RootsMagic backups (`.rmbackup`) and **GEDCOM** files (`.ged`), the format Ancestry and nearly every other genealogy program can export. See [What each file brings](#what-each-file-brings).

Everything runs in your browser. The file is parsed in a Web Worker and stored in IndexedDB on your device. It is never uploaded.

You can keep **several trees** on one device and switch between them. To share a tree with family, you create an **encrypted pack**. Send it to them as a file, or publish it on your own copy of the site. Either way they open it with a passcode, and it stays on their device between visits. See [Sharing with family](#sharing-with-family).

## Features

| Area | What you get |
| --- | --- |
| **Overview** | Key numbers, births by decade, top surnames, documented heritage, “on this day” anniversaries, and tree health |
| **Family tree** | A pan/zoom hourglass (ancestors left, descendants right, with spouses and siblings) and a fan chart colored by country, birth century or sex. An ancestor whose own facts name no country is drawn striped, in the country where a child of theirs was born |
| **People** | Search, filter (surname, century, direct ancestors, has issues, possibly living), relationship to the home person, completeness, CSV export |
| **Person profile** | Life-story timeline that combines personal events, family events, the facts other people shared with them (a household’s census, a wedding they witnessed) and historical context; a map of the life; family; sources and record links; the web links kept with the person; surname origin; research links |
| **Map** | Places sized by activity, parent-to-child migration arcs, and the family’s “center of gravity” drifting over time, with a time-lapse slider |
| **Timeline** | Lifelines of ancestors against wars, epidemics, migrations and more |
| **Insights** | *Social*: lifespan, child mortality, family size, parental and marriage ages, seasonality, occupations, military service. *Culture*: paper-trail heritage, birth country by century, surnames through time, naming traditions, record languages, religion. *Geography*: cross-border lives and lifetime distance. *Correlations*: Pearson matrix and a scatter explorer with a trend line |
| **Review** | Impossible or implausible dates, posthumous births, very young or old parents, possible duplicates, unsourced people, end-of-line ancestors, and place-name spelling variants. Mark findings reviewed and export a to-do list |
| **Census tracker** | One row per person and one column per census year: found, still to find, or maybe. A census is “to find” only when the tree shows the person alive and living in that country. United States, United Kingdom, Canada, Ireland and Norway so far. Exports to CSV. |
| **Media** | Photos, record images and documents in separate tabs. Each item says what it is and why it’s there (“Record image from the 1900 census, evidence for the birth of …”), with its people, places, source and dates. Group by person, source or decade, and search |
| **Facts** | Every fact in the tree as a list, for one fact type (Census, Baptism, a custom type…) or all of them, exported as a CSV file with one row per fact. |
| **Family book** | A printable book of ancestors (cover, pedigree, a narrative page per person, sources) that you can save as a PDF. Living people are left out by default |
| **Local history** | On a person’s page, notable events and institutions founded in the towns where they lived, during their lifetime, from Wikidata |
| **Sources** | Sources ranked by how many people they support, each with the web links kept on it and on its records |

Midnight (dark) and Daylight (light) themes are included. **Hide living people** masks names and photos of possibly living people for screen sharing.

## Free integrations

All are optional, keyless and called only from your browser:

- **OpenStreetMap tiles** for maps.
- **OpenStreetMap Nominatim** to locate places. It runs only when you click *Locate places*, makes 1 request per second, and caches the results. Only place names are sent. It goes on while you use the other pages, which show how far it has come, and your browser asks before you close the tab. Opening another tree stops it. What was found is kept, so a lookup that was cut short carries on from there.
- **Wikipedia REST API** for place descriptions and surname origins, on demand. Only the place name or surname is sent.
- **Wikidata SPARQL** for local history, on demand. Only Wikidata place IDs and a year range are sent.
- **Research deep links** to FamilySearch, Find a Grave, WikiTree and the Library of Congress’s Chronicling America. Nothing is sent until you click a link. A link carries that one person’s name and years, or their FamilySearch ID when the file has them linked.

A place your file gives coordinates for is on the map at that point from the start. Looking it up only adds its country and local history, and never moves it.

Historical context comes from a curated dataset bundled with the app (`src/data/history.ts`).

## Use it

Open **https://sm00thindian.github.io/BetterTree/** in any modern browser. There is no account and nothing to install.

**Just looking?** Choose **Explore a sample family** on the landing page. It opens a made-up family of 135 people across six generations, so you can try every page before bringing a tree of your own. The screenshots below are of that family.

| | |
| --- | --- |
| ![Overview of the sample family](docs/overview.png) | ![Fan chart colored by country](docs/fan.png) |
| ![Migration map](docs/map.png) | ![A person's life story](docs/person.png) |

1. **Save a copy of your tree.**
   - **RootsMagic:** open the **File** page and choose **Backup**. Tick **Backup media files** to bring your photos and record images. RootsMagic saves one `.rmbackup` file. Tested with RootsMagic 12. Versions 8 to 11 use the same file format and may work, with no guarantee. Version 7 and earlier are not supported.
   - **Ancestry:** open your tree’s settings and choose **Export tree**. You get a GEDCOM file. Tested with an Ancestry export.
   - **Anything else:** look for “Export GEDCOM”. If the program can put the pictures in one zip or `.gdz` file with it, choose that. If it asks for a character set, choose UTF-8.
2. **Open it in BetterTree.** Drop the file on the landing page, or tap the box to choose it. On a phone or tablet, save the file to iCloud Drive, Google Drive or Dropbox first and pick it from there. A bare `.rmtree` file also works, but without photos.
3. **Explore.** The tree stays in that browser until you remove it. BetterTree only reads the file; it never changes the original. To update the tree, save a new copy and add it with **Add a tree** under **Trees & sharing**. It is listed as a second copy that takes over what you set up (the home person, the findings you reviewed), places already found for the map stay found, and the earlier copy can then be removed there.

### What each file brings

| | RootsMagic backup | GEDCOM file |
| --- | --- | --- |
| People, families, facts, places, notes | Yes | Yes |
| Sources, citations and record links | Yes | Yes, as far as the program writes them |
| Photos and record images | Yes, with **Backup media files** ticked | Only when zipped with the file. An Ancestry export has none |
| Private facts | Yes | The people, families and facts marked confidential or private in the file |
| Private names, proof marks and shared facts | Yes | No: GEDCOM has no agreed way to write them |
| Living people | As marked in RootsMagic, or born within 100 years with no death recorded | Anyone who could still be alive, since GEDCOM has no mark for it |

A date that could be read two ways, such as 3/4/1791, is kept as written and listed on the Review page. The record numbers Ancestry gives people are not kept. A new copy takes over from an earlier one when both came from the same program. The same family from two programs is usually listed as two separate trees.

**On a phone or tablet** the site offers to add itself to the Home Screen, so it opens from its own icon like an app. On Android, use the **Add to Home Screen** button. On iPhone and iPad, tap **Share** in Safari, then **Add to Home Screen**; the Home Screen app keeps its own copy of your trees, so add it first and open your tree from there.

BetterTree is an independent project and is not affiliated with RootsMagic, Inc. or Ancestry.

## Develop

```sh
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (vitest)
npm run test:e2e     # browser tests (Playwright, uses your installed Chrome)
npm run typecheck    # tsc -b
npm run lint         # oxlint
npm run build        # static site in dist/
```

### Feedback address

"Send feedback" in the sidebar and on the landing page opens the visitor's mail app with a short template (page name and browser only, nothing from the tree). Set where it goes in a git-ignored `.env.local`:

```sh
cp .env.example .env.local   # then edit VITE_FEEDBACK_EMAIL
```

The address is read at build time, so it is part of the published site but never committed. Without it the link opens this repository's issue tracker.

### Counting visits

Off unless you turn it on. Set `VITE_GOATCOUNTER` in `.env.local` to the code of a free [GoatCounter](https://www.goatcounter.com/) site, and each time the app is opened it is counted there. The landing page then says so.

## Sharing with family

A shared tree is an **encrypted pack**: one zip file made in the app under **Trees & sharing → Create shareable pack**. The browser encrypts the tree and photos with a passcode you choose (AES-256-GCM, key from PBKDF2-SHA256 with 600,000 iterations). Without the passcode the file is random bytes. Choose four or more random words, and keep the passcode somewhere safe: it cannot be recovered or reset.

There are two ways to get a pack to family.

### Send the file (no setup)

1. Create the pack. For a file that is easy to send, set **Photos and documents** to **Small previews only**; full-size photos can make a pack hundreds of megabytes.
2. Send the zip with Google Drive, Dropbox, iCloud, AirDrop or similar. Send the passcode **separately**, for example by text or in person.
3. Your relative opens the site, chooses **Choose the pack file** under “Open a shared tree”, picks the zip and enters the passcode.

Nothing is uploaded to the site, and nobody needs a GitHub account. To send an updated tree, make a new pack and send that.

### Publish it (family only needs a link and the passcode)

This needs a copy of the site that you control, because a published tree is a set of encrypted files served alongside the app. The site above only carries its owner's family trees.

1. Fork this repository on GitHub and clone your fork. Install [Node.js](https://nodejs.org/), then run `npm install`.
2. Create a pack and publish it as described below. The first `npm run deploy` creates the `gh-pages` branch.
3. In your fork's **Settings → Pages**, choose **Deploy from a branch** and the `gh-pages` branch. Your site is then at `https://<your-user>.github.io/<your-fork>/`.

The site is a static page on GitHub Pages. It is invite-only because the tree data is encrypted with the passcode, not hidden behind a login screen.

1. Create the pack as above. It downloads as `bettertree-pack-<id>.zip`.
2. Publish it:
   ```sh
   npm run deploy -- ~/Downloads/bettertree-pack-<id>.zip
   ```
   Give it the pack zip, not your backup or GEDCOM file: those are not encrypted, and the command refuses them. This builds the site, adds the pack under `trees/<id>/`, and force-pushes a single commit to the `gh-pages` branch. Packs are kept locally in `published/` (git-ignored) and never reach `main`.
3. Send the link and the passcode to family **separately**. Visitors enter the passcode once; the tree then stays in their browser between visits.

Multiple people can each publish their own tree with their own passcode. A passcode opens only its own tree. Other commands: `npm run deploy -- --list`, `npm run deploy -- --remove <id>`, and `npm run deploy` to republish after code changes. To change a passcode, create a new pack and remove the old id.

Things to know:
- Living people are included in packs (the passcode is the protection). Visitors can still turn on *Hide living* for screen sharing.
- What you marked private in RootsMagic is left out of a pack unless you tick the box when you create it: facts and alternate names with the Private box ticked, and the part of a note inside {braces}. You still see all of it in your own copy, marked with a lock. A tree you added before this was introduced has none of those marks stored, and the share dialog says so: add the backup again before making a new pack from it. The printable family book follows the same rule.
- A fact you marked *Disproven* in RootsMagic is listed as disproven on the person's page and is not counted anywhere else.
- Notes, review marks and the home person are saved per device. Visitors can’t change the published tree.
- Anyone who has the passcode can keep a copy. Revoking access means removing the pack and publishing a new one with a new passcode. A pack sent as a file cannot be taken back.

## Privacy

- When visit counting is on, and the landing page says so when it is, the site counts how often it is opened, with [GoatCounter](https://www.goatcounter.com/help/privacy): the country (in some, such as the United States, also the state or region), language, browser and system, and the name of the site that linked to it. There are no cookies. Nothing from a tree is sent, nor which pages are looked at, and browsers that ask not to be tracked are not counted.
- Family data files (`*.rmbackup`, `*.rmtree`, `*.ged`, `*.gdz`, `artifacts/`) and packs (`published/`, `bettertree-pack-*.zip`) are git-ignored. Never commit them.
- Trees live in the browser’s IndexedDB for this site. Remove one from **Trees & sharing**.

## Tech

React 19, TypeScript, Vite, Tailwind CSS v4, sql.js (SQLite in WebAssembly), fflate, d3-hierarchy and d3-zoom, Recharts, Leaflet, idb-keyval.

## Thanks

BetterTree reads the RootsMagic database, whose layout RootsMagic does not publish. What is known about it was worked out and written down by volunteers at [SQLite Tools for RootsMagic](https://sqlitetoolsforrootsmagic.com/): the data dictionary, the date decoder, and R. Steven Turley’s layout of the sort date. BetterTree uses none of their code, and owes them much of what it understands. Richard Otter’s [RootsMagic Database Design](https://github.com/RichardOtter/RootsMagic_Database_Design) notes describe the same database table by table, and are where reading a source’s web links came from.

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and please never attach real family data.

## License

BetterTree is licensed under the [Apache License 2.0](LICENSE). Copyright 2026 BetterTree Contributors; see [NOTICE](NOTICE).

The built site bundles third-party software and fonts under their own licenses. `npm run build` collects their notices into `THIRD-PARTY-LICENSES.txt`, which is served with the site. Most are MIT, ISC, BSD or the Open Font License. One, the `react-leaflet` map component, is under the [Hippocratic License 2.1](https://firstdonoharm.dev/version/2/1/license/), which adds conditions on use that Apache 2.0 does not. If you fork BetterTree, those conditions apply to your copy too.

BetterTree is not affiliated with RootsMagic, Inc. or Ancestry.
