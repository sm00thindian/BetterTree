# Contributing to BetterTree

Thanks for helping. BetterTree is a free viewer for RootsMagic family trees, built in spare time.

## Reporting a problem or an idea

- Use **Send feedback** in the app, or open an issue on GitHub.
- Say which page you were on, what you expected and what happened. A screenshot helps.
- Say which RootsMagic version made your backup. Only version 12 is tested.

## Never share real family data

The repository is public. Do not attach a `.rmbackup` or `.rmtree` file to an issue, and blur or crop names of living people out of screenshots. If a bug needs data to reproduce, describe the shape of it ("a person with two birth events, one with only a year") so a fictional example can be made.

The same rule applies to code: tests and fixtures use invented people only (`src/lib/__tests__/fixtures.ts`).

## Changing the code

Setup and commands are in the [README](README.md#develop). Before opening a pull request, run:

```sh
npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build
```

A few rules that are easy to miss:

- No backend and no paid or keyed services. Everything runs in the browser.
- Only place names and surnames may be sent to outside services, never people's names, dates or IDs. The visit counter (`src/lib/visits.ts`) sends nothing from the app at all: one fixed page name, and the site that linked here.
- Wherever a person's name, photo or dates appear, respect the "hide living people" setting (`isHidden`, `displayName`).

`CLAUDE.md` describes the architecture and conventions in more detail.

## License of contributions

BetterTree is licensed under the [Apache License 2.0](LICENSE). By submitting a contribution you agree it is provided under the same license. Contributors are listed by GitHub on the repository page; there is no separate list to maintain.
