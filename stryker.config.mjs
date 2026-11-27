import { execSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

const LOGIC =
  /^src\/(utils\/Helpers|hooks|services)\/.*\.(js|ts)$|^src\/.*\/validate[A-Z]\w*\.js$/
const TEST = /^src\/.*\.test\.(js|jsx|ts|tsx)$/
const SKIPPED = /(\.test\.|\.d\.ts$|\/index\.js$|\.worker\.js$)/

const git = (command) =>
  execSync(`git ${command}`, { encoding: 'utf8' }).split('\n').filter(Boolean)

const changedFiles = () => {
  const base = process.env.MUTATE_BASE
    ? git(`merge-base HEAD ${process.env.MUTATE_BASE}`)[0]
    : 'HEAD'
  return [
    ...new Set([
      ...git(`diff --name-only --diff-filter=d ${base}`),
      ...git('ls-files --others --exclude-standard'),
    ]),
  ].filter((file) => existsSync(file))
}

const changed = changedFiles()
const mutate = changed.filter((file) => LOGIC.test(file) && !SKIPPED.test(file))

const ownTests = (file) => {
  const stem = path.basename(file).replace(/\.\w+$/, '')
  return readdirSync(path.dirname(file))
    .filter((name) => name.startsWith(`${stem}.`))
    .map((name) => path.join(path.dirname(file), name))
    .filter((name) => TEST.test(name))
}

const tests = mutate.flatMap(ownTests)

export default {
  testRunner: 'jest',
  jest: {
    configFile: 'jest.config.js',
    config: { testMatch: tests.map((file) => `<rootDir>/${file}`) },
    enableFindRelatedTests: false,
  },
  coverageAnalysis: 'perTest',
  mutate,
  ignorePatterns: [
    '.output',
    '.wxt',
    'coverage',
    'test-results',
    'playwright-report',
    'reports',
  ],
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  thresholds: { high: 90, low: 80, break: null },
  ignoreStatic: true,
  concurrency: 6,
  timeoutMS: 5000,
  dryRunTimeoutMinutes: 30,
  tempDirName: '.stryker-tmp',
}
