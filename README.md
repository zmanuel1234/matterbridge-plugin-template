# Matterbridge Plugin Template

A Matterbridge dynamic platform plugin: the example from Luligu's own plugin template, an outlet
and a thermostat.

## Using this template

This repository is [Luligu/matterbridge-plugin-template](https://github.com/Luligu/matterbridge-plugin-template)
with the setup of the author's other plugins on top. It shares that template's git history, so
Luligu's changes can be merged in rather than copied.

### Starting a new plugin

1. On GitHub, **Use this template → Create a new repository**, named like the npm package
   (`matterbridge-…`), public.
2. In a clone of it, run the setup once, then commit:

   ```
   node tools/new-plugin.mjs matterbridge-my-device "My Device"
   npm install
   npm run verify
   ```

   It renames the package and its settings files (`matterbridge-my-device.config.json` and
   `.schema.json`, which Matterbridge looks up by the package's name), the platform's class
   (`MyDevicePlatform`) and the display name everywhere, uses the display name as the
   description (Matterbridge's name for the plugin in its log), resets the version to 0.1.0 and the
   changelog, removes this section and the weekly sync job, and deletes itself.
3. Repository settings, as in the other plugins:
   - **Rulesets** (Settings → Rules → Rulesets): `main` on the default branch (restrict deletions,
     block force pushes, require a pull request with 0 approvals, require the status checks
     `check` and `dependency-review` from GitHub Actions) and `version` on tags `refs/tags/v*`
     (restrict creations is off; restrict updates and deletions, block force pushes).
   - **Advanced Security** (Settings → Advanced Security): Dependabot alerts and security updates,
     CodeQL default setup, secret scanning with push protection, private vulnerability reporting.
   - **General**: automatically delete head branches; no wiki or projects.
4. On npmjs.com: the first version is published once from your computer (`npm publish`, which
   runs `npm run verify` first), because a trusted publisher can only be set up on a package
   that exists. Then, in the package's **Settings**: **Trusted Publisher** → GitHub Actions, this
   repository, workflow `publish.yml`, with **npm dist-tag** allowed; **Publishing access** →
   require two-factor authentication and disallow tokens. Every later version is published by
   creating a GitHub release.
5. Add the new repository's name to the header comments of the shared files (ci.yml,
   publish.yml, dependency-review.yml, dependabot.yml, .oxlintrc.json and
   `check-matterbridge.mjs`) in every plugin, so they stay the same everywhere.

Then replace the example in `src/module.ts` with the real devices (Luligu's
[Matterbridge documentation](https://github.com/Luligu/matterbridge#readme) and the
[example plugins](https://github.com/Luligu/matterbridge-example-dynamic-platform) show the device
types and clusters), the settings in the schema and config files, and this README's text with the
plugin's own.

### What differs from Luligu's template

Kept from Luligu's template: the example platform (`src/module.ts`, with a change notice), the
settings files (`matterbridge-plugin-template.config.json` and `.schema.json`), TypeScript 7 and
oxlint, and Apache-2.0. Different:

- **Linting:** the same oxlint rules as the other plugins (`.oxlintrc.json`: bugs, not
  formatting, with the type-aware promise checks); no oxfmt formatting.
- **Tests** with Node's test runner instead of Vitest: Luligu's test of the example, in strict
  TypeScript (`test/module.test.ts`, with the devices in a Matter server node that is never
  started; `test/v4only.cjs` keeps its mDNS on IPv4 for machines without IPv6 multicast, as in
  matterbridge-wyze-robovac-plus), and a test that loads the build the way Matterbridge's plugin
  manager does (`test/package.test.ts`).
- **Matterbridge for development** is installed with `--no-save` by `npm run dev:matterbridge`,
  which `verify` and `test:matrix` run first, instead of `npm link` to a global Matterbridge.
  Either way it is never listed in `package.json`: Matterbridge refuses a plugin that lists it or
  matter.js in any dependency list.
- **Workflows:** `ci.yml` (verify, the Node 22/24/26 matrix, npm signature audit), `publish.yml`
  (trusted publishing when a GitHub release is published; the template's own releases only get
  notes, never npm) and `dependency-review.yml`, shared byte for byte with the other plugins (apart
  from `publish.yml`'s one `if:` line that skips the template itself, as in
  homebridge-plugin-template), instead of Luligu's build, publish (which also publishes a dev
  version every night), codecov and chip-test workflows; GitHub's CodeQL default setup instead of
  `codeql.yml`; Dependabot, issue forms, `SECURITY.md` and `CHANGELOG.md`.
- **Checks** run by `npm run verify` (`.github/scripts/check-matterbridge.mjs`): what Matterbridge's
  plugin manager requires before it loads a plugin (an ES module with a `main`, no Matterbridge or
  matter.js in any dependency list, a default-exported function), a short description (Matterbridge
  names the plugin's log lines after it), the default config fitting the schema, Node 22, 24 and 26,
  and what npm would publish.
- **Left out:** mb-run's settings (`automator`) and scripts, the AI-agent instruction files, the
  devcontainer, Luligu's helper scripts, the CHIP conformance tests, the production tsconfig
  variants, type declarations in the build, and the two unused runtime dependencies. `mb-run
  --upgrade` isn't used: it replaces these shared files with Luligu's on every run. Dependabot
  opens the dependency updates instead.

### Keeping up with Luligu's template

Every Monday `.github/workflows/upstream-sync.yml` checks Luligu's template (branch `main`)
and, when it has commits this one hasn't merged, opens an issue here listing them (or updates the
open one); it closes the issue at its next run after they're merged. To merge them, run the
commands below, resolve any conflicts in favour
of the setup above (changes to the example and the settings files can usually be taken), run
`npm run verify`, and open a pull request merged with **Create a merge commit** (not squash), so
the shared history continues:

```
git remote add upstream https://github.com/Luligu/matterbridge-plugin-template.git
git fetch upstream
git merge upstream/main
```

## Requirements

- Matterbridge 3.11.0 or later.
- Node.js 22, 24 or 26.

## Installation

<!-- template only: tools/new-plugin.mjs removes this -->
> This template isn't published on npm (`private` in package.json): the npm package called
> `matterbridge-plugin-template` is someone else's. The text below is for a plugin made from it.

<!-- /template only -->

In the Matterbridge frontend, install `matterbridge-plugin-template` from the **Plugins** section,
or run:

```
npm install -g matterbridge-plugin-template
matterbridge --add matterbridge-plugin-template
```

## Configuration

Set it up in the plugin's settings in the Matterbridge frontend.

| Setting | Default | What it does |
| --- | --- | --- |
| `whiteList` | empty | Only these devices are exposed; empty exposes all. |
| `blackList` | empty | These devices are not exposed. |
| `debug` | `false` | Debug logging, for finding a problem. |
| `unregisterOnShutdown` | `false` | Removes all its devices when Matterbridge shuts down. For debugging only. |

## Development

The plugin and its tests are written in TypeScript (`src/`, `test/`). It's published as compiled
JavaScript (`dist/`).

```
npm ci                    # installs the development tools
npm run dev:matterbridge  # installs Matterbridge for development (not saved in package.json)
npm test                  # runs the tests (npm run build first: one loads the build)
npm run check             # type checking
npm run lint              # oxlint
npm run build             # build only
npm run verify            # everything CI checks, Matterbridge included
```

To try it in a local Matterbridge (`--homedir` keeps it apart from a Matterbridge you already run):

```
npm run dev:matterbridge && npm run build
npx matterbridge --homedir ./.cache/home --add .
npx matterbridge --homedir ./.cache/home --bridge --novirtual
```

`npm publish` runs `npm run verify` first.

Releases are published to npm by GitHub Actions (`.github/workflows/publish.yml`, the same in the author's other plugins) when a GitHub release is published. The tag must be `v` followed by the version in `package.json`, and **Set as a pre-release** must be ticked exactly for a version with a `-`; a release without notes gets the CHANGELOG section for the version. The workflow runs `npm run release:check`, adds the package and its `SHA256SUMS` to the release, and publishes that package with npm's trusted publishing: a `-dev-` version to npm's `dev` tag, any other pre-release to `beta`, a stable version to `latest` (and then removes an older `beta`). **Run workflow** with a release's tag publishes a release that already exists. CI (`.github/workflows/ci.yml`, also shared) runs `npm run verify` on Node 24 and `npm run test:matrix` on Node 22, 24 and 26.

Each version has a section in `CHANGELOG.md`: `## 1.2.3 - date`, an optional one-line summary, then bullets (no Added/Changed/Fixed headings). A release published without notes takes that section as its notes.

## License

Apache-2.0, as Luligu's template; `src/module.ts` keeps its copyright notice.
