#!/usr/bin/env node
// Shared by the author's Matterbridge plugins (matterbridge-plugin-template and the plugins made
// from it): meant to be the same file in all of them. package.json's "verify" runs it, and "release:check"
// with --release.
//
// Checks the package against what Matterbridge's plugin manager requires before it loads a
// plugin, and the plugin's settings files, before CI passes or a release is published.
// Usage: node .github/scripts/check-matterbridge.mjs [--release]
//   --release  also requires a CHANGELOG.md section for the version in package.json
//              and the built entry point (run after `npm run build`).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import process from 'node:process'
import console from 'node:console'
import Ajv from 'ajv'

const release = process.argv.includes('--release')
const errors = []
const fail = (msg) => errors.push(msg)
const read = (file) => readFileSync(file, 'utf8')
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const json = (file) => {
  try {
    return JSON.parse(read(file))
  } catch (e) {
    fail(`${file} is missing or not valid JSON: ${e.message}`)
    return undefined
  }
}

const pkg = JSON.parse(read('package.json'))
const name = pkg.name ?? ''

// Package identity. Matterbridge's plugin manager refuses a plugin without a name, that isn't an
// ES module or that has no main entry point; its frontend shows the description and author, and
// links the README and CHANGELOG through repository.url.
if (!/^(@[^/]+\/)?matterbridge-/.test(name)) fail('package name must start with "matterbridge-"')
if (pkg.type !== 'module') fail('package.json "type" must be "module" (Matterbridge loads only ES module plugins)')
if (!pkg.main) fail('package.json needs a "main" entry point')
if (!pkg.description) fail('package.json needs a description (Matterbridge shows it as the settings title)')
// Matterbridge also names the plugin's log lines after its description: keep it a short name.
else if (pkg.description.length > 40) fail(`package.json description is ${pkg.description.length} characters: Matterbridge names every log line after it, so keep it a short name (40 at most)`)
if (!pkg.author) fail('package.json needs an author (Matterbridge shows it)')
if (!pkg.license) fail('package.json needs a license')
if (!/github\.com/.test(pkg.repository?.url ?? '')) fail('repository must point at the GitHub repository (Matterbridge links its README and CHANGELOG from it)')
if (!/github\.com\/.+\/issues/.test(pkg.bugs?.url ?? '')) fail('bugs.url must point at the GitHub issues page')
if (!pkg.keywords?.includes('matterbridge')) fail('keywords must include "matterbridge"')

// Matterbridge refuses a plugin that lists itself or matter.js in any dependency list, even as a
// development dependency (PluginManager.findInvalidDependencies): it provides them to the plugin.
// "verify" and "test:matrix" install Matterbridge with --no-save instead.
for (const type of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'bundledDependencies', 'bundleDependencies']) {
  const list = pkg[type]
  const names = Array.isArray(list) ? list : Object.keys(list ?? {})
  const bad = names.filter((n) => /^(matterbridge|@matter|@project-chip)/.test(n))
  if (bad.length) fail(`${type} lists ${bad.join(', ')}: Matterbridge refuses plugins that do (use "npm run dev:matterbridge")`)
}

// Supported Node.js: every LTS Matterbridge supports (22, 24, 26). Accepts ranges written as
// "^22", ">=22", "^22 || ^24" and the like.
const covers = (range, major) =>
  range.split('||').some((alt) => {
    if (alt.includes('<')) return false // an upper bound could exclude this major; keep ranges simple
    const m = alt.trim().match(/^(\^|~|>=)?\s*v?(\d+)/)
    if (!m) return false
    const base = Number(m[2])
    return m[1] === '>=' ? base <= major : base === major
  })
for (const major of [22, 24, 26]) {
  if (!covers(pkg.engines?.node ?? '', major)) fail(`engines.node must include Node ${major} (Matterbridge's supported LTS)`)
}

// The settings files Matterbridge reads from the plugin's folder: <name>.config.json (the default
// config, copied when the plugin is added) and <name>.schema.json (the settings form).
// Matterbridge uses the full package name, scope included.
const configFile = `${name}.config.json`
const schemaFile = `${name}.schema.json`
const config = json(configFile)
const schema = json(schemaFile)
if (config) {
  if (config.name !== name) fail(`${configFile} "name" must be "${name}"`)
  if (!['DynamicPlatform', 'AccessoryPlatform'].includes(config.type)) fail(`${configFile} "type" must be "DynamicPlatform" or "AccessoryPlatform"`)
}
if (schema) {
  if (schema.type !== 'object' || !isObject(schema.properties)) fail(`${schemaFile} must describe an object with "properties"`)
  // Every setting has a title (the form's label) and a type.
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    if (!prop.title) fail(`${schemaFile}: setting ${key} has no title`)
    if (!prop.type) fail(`${schemaFile}: setting ${key} has no type`)
  }
  // It is a JSON Schema the form can use (Matterbridge's form adds its own keywords, such as
  // "ui:widget" and "selectFrom", so unknown keywords are allowed), and the default config fits it.
  const ajv = new Ajv({ strict: false, allErrors: true })
  try {
    const validate = ajv.compile(schema)
    if (config && !validate(config)) {
      for (const e of validate.errors ?? []) fail(`${configFile} doesn't fit ${schemaFile}: ${e.instancePath || '(top level)'} ${e.message}`)
    }
  } catch (e) {
    fail(`${schemaFile} does not compile: ${e.message}`)
  }
}

// The plugin's own code exports the function Matterbridge calls to create the platform.
// Matterbridge calls it without awaiting it, so it must not be async (test/package.test.ts also
// calls the built one).
let sources
try {
  sources = execFileSync('git', ['ls-files', 'src/*.ts', 'src/**/*.ts'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n')
} catch {
  // Not a git checkout (a downloaded copy): every .ts file under src/.
  sources = readdirSync('src', { recursive: true }).map((f) => `src/${f}`).filter((f) => f.endsWith('.ts'))
}
sources = sources.filter((f) => f && !f.endsWith('.d.ts'))
// Not tracked by git yet (a new file, or a folder inside some other repository): read src/ itself.
if (!sources.length) sources = readdirSync('src', { recursive: true }).map((f) => `src/${f}`).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
if (!sources.map(read).some((code) => /export default function|export \{[^}]*\bas default\b[^}]*\}|export default [A-Za-z_$][\w$]*\s*;/.test(code))) {
  fail('no file in src/ has a non-async "export default function" (the function Matterbridge calls to create the platform)')
}

// No scripts that run when a user installs the plugin from npm and could change their system.
for (const hook of ['preinstall', 'install', 'postinstall']) {
  if (pkg.scripts?.[hook]) fail(`package.json must not have a "${hook}" script`)
}

// What npm would publish.
const packed = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' }))[0]
const files = new Set(packed.files.map((f) => f.path))
for (const needed of ['package.json', configFile, schemaFile, 'README.md', 'LICENSE', 'CHANGELOG.md']) {
  if (!files.has(needed)) fail(`the npm package would not contain ${needed}`)
}
for (const f of files) {
  if (/(^|\/)(test|\.github)\//.test(f) || /^scripts\//.test(f) || /\.tgz$/.test(f) || /(^|\/)\.env/.test(f)) fail(`the npm package would contain ${f}`)
}

if (release) {
  const main = pkg.main?.replace(/^\.\//, '')
  if (!main || !existsSync(main)) fail(`the built entry point ${pkg.main} is missing (run npm run build first)`)
  else if (!files.has(main)) fail(`the npm package would not contain ${main}`)
  const changelog = read('CHANGELOG.md')
  const heading = new RegExp(`^##+ \\[?v?${pkg.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]?(\\s|$)`, 'm')
  if (!heading.test(changelog)) fail(`CHANGELOG.md has no "## ${pkg.version}" section`)
}

if (errors.length) {
  for (const e of errors) console.error(`::error::${e}`)
  process.exit(1)
}
console.log(`Matterbridge checks passed for ${name}@${pkg.version}${release ? ' (release)' : ''}`)
