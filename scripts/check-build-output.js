#!/usr/bin/env node
/**
 * Asserts the built extension bundles contain every page the code opens at
 * runtime and every file their manifest.json points to, that the manifest is
 * MV3, and that the toolbar icon has no popup (WXT turns any entrypoint
 * named popup.html into one, which hides the side panel). Regression guard:
 * the background opens `runtime.getURL('wallet.html')` as the
 * approval-window fallback (src/background/main.js) — the webpack→WXT
 * migration silently dropped that entrypoint, so the fallback opened a dead
 * page and dApp connect approvals surfaced as the wallet dashboard instead
 * of a permission prompt. A missing page here fails CI before it can ship.
 *
 * Usage: node scripts/check-build-output.js [.output/chrome-mv3] [...]
 * (defaults to every built target directory under .output)
 */
const fs = require('fs')
const path = require('path')

const OUTPUT_DIR = path.resolve(__dirname, '..', '.output')

// Pages referenced by runtime code (keep in sync with the source):
const REQUIRED_PAGES = ['index.html', 'wallet.html']

const targets = process.argv.slice(2)
const dirs = targets.length
  ? targets
  : fs
      .readdirSync(OUTPUT_DIR)
      .filter((name) => fs.statSync(path.join(OUTPUT_DIR, name)).isDirectory())
      .map((name) => path.join(OUTPUT_DIR, name))

if (dirs.length === 0) {
  console.error(
    'check-build-output: no build output found — run `npm run build` first',
  )
  process.exit(1)
}

const readManifest = (dir) => {
  const manifestPath = path.join(dir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) return null
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
}

const manifestProblems = (manifest) => [
  ...(manifest.manifest_version === 3
    ? []
    : [`manifest_version is ${manifest.manifest_version}, expected 3`]),
  ...(manifest.action?.default_popup
    ? [
        `action.default_popup is ${manifest.action.default_popup}: the toolbar icon must open the side panel / sidebar`,
      ]
    : []),
]

const manifestFiles = (manifest) => {
  const icons = (value) =>
    typeof value === 'string' ? [value] : Object.values(value ?? {})
  return [
    manifest.background?.service_worker,
    ...(manifest.background?.scripts ?? []),
    manifest.side_panel?.default_path,
    manifest.sidebar_action?.default_panel,
    ...icons(manifest.icons),
    ...icons(manifest.action?.default_icon),
    ...icons(manifest.sidebar_action?.default_icon),
    ...(manifest.content_scripts ?? []).flatMap((script) => [
      ...(script.js ?? []),
      ...(script.css ?? []),
    ]),
    ...(manifest.web_accessible_resources ?? []).flatMap(
      (entry) => entry.resources ?? [],
    ),
  ].filter((file) => typeof file === 'string' && !file.includes('*'))
}

let failed = false
for (const dir of dirs) {
  const label = path.relative(path.dirname(OUTPUT_DIR), dir)
  const manifest = readManifest(dir)
  if (manifest === null) {
    console.error(`  MISS  ${label}/manifest.json`)
    failed = true
    continue
  }
  for (const problem of manifestProblems(manifest)) {
    console.error(`  BAD   ${label}/manifest.json — ${problem}`)
    failed = true
  }
  for (const file of new Set([...REQUIRED_PAGES, ...manifestFiles(manifest)])) {
    if (fs.existsSync(path.join(dir, file))) {
      console.log(`  OK    ${label}/${file}`)
    } else {
      console.error(`  MISS  ${label}/${file} — required at runtime`)
      failed = true
    }
  }
}

if (failed) {
  console.error(
    '\ncheck-build-output: FAILED — see the MISS / BAD lines above ' +
      '(scripts/check-build-output.js header).',
  )
  process.exit(1)
}
console.log('\ncheck-build-output: manifest and all required files OK')
