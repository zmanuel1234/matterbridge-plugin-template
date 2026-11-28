#!/usr/bin/env node
// Turns a copy of matterbridge-plugin-template into a new plugin, once, in a fresh repository:
//
//   node tools/new-plugin.mjs matterbridge-my-device "My Device"
//
// The template is Luligu/matterbridge-plugin-template with the setup of the author's other plugins
// on top (see the README).
//
// Renames the npm package (and the GitHub links, the repository having the same name), its
// settings files (<name>.config.json and <name>.schema.json, which Matterbridge looks up by the
// package's name), the platform's class (TemplatePlatform becomes MyDevicePlatform) and the
// display name in every tracked file; sets the version to 0.1.0 with a fresh changelog; removes
// the README's "Using this template" section; then deletes this script. The shared files
// (.github/ apart from the issue forms, .oxlintrc.json) don't name the template and are left
// alone, so they stay the same as in the other plugins. Commit the result, after `npm install`
// and `npm run verify`.
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, rmdirSync, readdirSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import console from 'node:console'

const [name, displayName] = process.argv.slice(2)
const fail = (msg) => {
  console.error(`new-plugin: ${msg}`)
  process.exit(1)
}
if (!name || !displayName) {
  fail('usage: node tools/new-plugin.mjs <npm name, matterbridge-…> "<Display Name>"')
}
if (!/^matterbridge-[a-z0-9][a-z0-9-]*$/.test(name)) fail(`"${name}": the npm name must be matterbridge- followed by lowercase letters, digits and hyphens`)
if (/["\\]/.test(displayName) || !displayName.trim()) fail('the display name must not be empty or contain " or \\')
const words = displayName.match(/[A-Za-z0-9]+/g) ?? []
const className = `${words.map((w) => w[0].toUpperCase() + w.slice(1)).join('')}Platform`
if (!/^[A-Z][A-Za-z0-9]*Platform$/.test(className)) fail(`"${displayName}": the display name must start with a letter (it names the platform's class)`)
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
if (pkg.name !== 'matterbridge-plugin-template') fail('this checkout is no longer the template (package.json was renamed already)')

// The settings files Matterbridge looks up by the package's name.
for (const kind of ['config', 'schema']) {
  execFileSync('git', ['mv', `matterbridge-plugin-template.${kind}.json`, `${name}.${kind}.json`])
}

const self = 'tools/new-plugin.mjs'
const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
  .split('\n')
  // The shared files stay as they are; the issue forms (.github/ISSUE_TEMPLATE) are this plugin's own.
  .filter((f) => f && f !== self && f !== 'package-lock.json' && f !== '.oxlintrc.json' && !(f.startsWith('.github/') && !f.startsWith('.github/ISSUE_TEMPLATE/')))
// The template's own name, but not Luligu's template it is built on
// (Luligu/matterbridge-plugin-template), which the README and comments name.
const replacements = [
  // The settings form's description (Matterbridge replaces it when it loads the plugin anyway).
  [/"matterbridge-plugin-template v\. [\d.]+ by https:\/\/github\.com\/Luligu"/g, `"${displayName}"`],
  [/(?<!Luligu\/)matterbridge-plugin-template/g, name],
  [/TemplatePlatform/g, className],
  [/Matterbridge plugin template/gi, displayName],
  // Luligu's header in src/module.ts.
  ['This file contains the plugin template.', `This file contains the ${displayName} plugin.`],
  // The notes that are only true of the template (README.md, SECURITY.md).
  [/<!-- template only: [^>]*-->\r?\n[\s\S]*?<!-- \/template only -->\r?\n(\r?\n)?/g, ''],
]
for (const file of files) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    continue
  }
  let out = text
  for (const [from, to] of replacements) out = out.replace(from, to)
  if (out !== text) {
    writeFileSync(file, out)
    console.log(`updated ${file}`)
  }
}

// A fresh version, description (Matterbridge's name for the plugin in its log and settings), author
// and changelog.
const updated = JSON.parse(readFileSync('package.json', 'utf8'))
updated.version = '0.1.0'
// The template isn't published; the plugin is.
delete updated.private
updated.description = displayName
updated.author = 'Manuel Zamfir'
writeFileSync('package.json', `${JSON.stringify(updated, null, 2)}\n`)
writeFileSync('CHANGELOG.md', '# Changelog\n\n## 0.1.0 - unreleased\n\n- First version.\n')

// The README's instructions for using the template.
const readme = readFileSync('README.md', 'utf8')
const start = readme.indexOf('## Using this template')
const end = readme.indexOf('\n## ', start + 1)
if (start >= 0 && end > start) writeFileSync('README.md', readme.slice(0, start) + readme.slice(end + 1))

// package-lock.json names the package too; its dependency versions stay as they are.
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
lock.name = name
lock.version = '0.1.0'
if (lock.packages?.['']) Object.assign(lock.packages[''], { name, version: '0.1.0' })
writeFileSync('package-lock.json', `${JSON.stringify(lock, null, 2)}\n`)
// The weekly sync with Luligu's template is for the template only.
rmSync('.github/workflows/upstream-sync.yml', { force: true })
rmSync(self)
if (readdirSync('tools').length === 0) rmdirSync('tools')
// Staged, so that the checks (which list the files with git) don't look for the removed ones.
execFileSync('git', ['add', '-A'])
console.log(`\n${name} (${className}) is ready: run npm install, npm run verify, then commit.`)
