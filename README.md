# Mojito Browser Extension

![branch status](https://github.com/mintlayer/mojito-browser-extension/actions/workflows/node.js.yml/badge.svg)

> **Note:** This repository is not part of the Mintlayer Bug Bounty Program. See [SECURITY.md](SECURITY.md) for the security policy and how to report issues.

## Requirements

Node.js 22 (see `.nvmrc`; CI runs on 22.x). Run `nvm use` to switch to it.

## Setup

Just clone the project, install deps and you are good to go:

```
git clone git@github.com:mintlayer/mojito-browser-extension.git
cd mojito-browser-extension
npm i
```

`npm i` also installs the Git hooks (Husky, see [Checks](#checks)).

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the extension in development mode with HMR (WXT): build output lives in
`.output/chrome-mv3-dev` and the browser auto-reloads extension pages when you
save. Load it once via `chrome://extensions` → _Load unpacked_ →
`.output/chrome-mv3-dev`.

`npm run start:firefox` does the same for Firefox (`.output/firefox-mv3-dev`).

### `npm run start:browser`

Same dev server as `npm start`, and also opens the wallet UI as a regular page
in a browser tab at [http://localhost:3000](http://localhost:3000) (it
redirects to `/src/entrypoints/index.html`). Extension-only features, such as
dApp approvals routed through the background, need the loaded extension. Set
`BROWSER=none` to skip opening the tab.

### `npm test`

Runs the Jest unit-test suite.

`npm run coverage` runs it with a coverage report (written to `coverage/`).

### `npm run test:mutation`

Runs Stryker mutation tests on the logic files (`src/utils/Helpers`,
`src/hooks`, `src/services`, `validate*.js`) that are new or changed in the
working tree, against their own tests. Set `MUTATE_BASE=main` to cover
everything changed since the branch left `main`. The report is written to
`reports/mutation/`.

### `npm run lint`

Runs ESLint on `src/`.

### `npm run typecheck`

Runs the TypeScript compiler without emitting files (`tsc --noEmit`).

### `npm run pretty-quick`

Formats the files changed since the last commit with Prettier.
`npm run pretty-quick-check` only checks them, and
`npm run pretty-quick-check-branch` checks everything changed since `main`
(this is what CI runs).

### `npm run audit:imports`

Checks every local import in `src/` for paths and aliases that do not
resolve, and for named imports that the target module does not export.

### `npm run e2e`

Runs E2E tests with Playwright in headless mode. It builds the production
extension first and serves `.output/chrome-mv3` on
[http://localhost:8000](http://localhost:8000), reusing a server already
running there. Install the browser once with `npx playwright install chromium`.

> E2E tests are not run in CI, so they can lag behind the UI.

#### Developer mode

If you want to create new tests, you can have the visual Playwright interface. To do that, run:

`npm run e2e:ui`.

To watch the tests run in a visible browser window, run:

`npm run e2e:debug`.

### `npm run build`

Builds the extension for production to `.output/chrome-mv3` (WXT + Vite).
The build is minified and the filenames include the hashes.

`npm run build:firefox` targets Firefox and `npm run build:staging` builds
with `.env.staging` variables.

Every build ends with `npm run check:build-output`, which fails if a page the
code opens at runtime (`index.html`, `wallet.html`) or a file the manifest
points to is missing, if the manifest is not MV3, or if the toolbar icon has
a popup.

## Packaging & Loading

`npm run zip` produces a store-ready archive at
`.output/Mojito_Browser_Extension_Chrome.zip`, and `npm run zip:firefox`
produces `.output/Mojito_Browser_Extension_Firefox.zip`. Both go to the GitHub
release and to their store.

`npm run zip:firefox` also produces `.output/Mojito_Browser_Extension_Sources.zip`
for the Firefox Add-ons source code upload: every file tracked in Git except
the tests.

To load a build manually: `chrome://extensions` → _Load unpacked_ →
`.output/chrome-mv3` (Firefox: `about:debugging` → _Load Temporary Add-on_ →
any file inside `.output/firefox-mv3`).

> Manifest changes (permissions, hosts, entrypoints) require a full
> extension reload in the browser — WXT reloads pages, but Chrome only
> re-reads the manifest on `chrome://extensions` → reload.

## Checks

On every commit, the Husky pre-commit hook formats the staged files with
Prettier, then runs `npm run lint` and `npm test`.

On every pull request to `main`, and on every push to `main`, the
[Node.js CI](.github/workflows/node.js.yml) workflow runs ESLint, the
typecheck, the Prettier check, the unit tests and the Chrome and Firefox
builds.

## How to Contribute

[Check here](./CONTRIBUTING.md) what you should do, and the rules you should follow, to contribute to this project.
