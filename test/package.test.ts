// The built package, as Matterbridge's plugin manager loads it: package.json's "main", resolved
// from the plugin's folder and imported, has a default export that creates the platform; the
// settings files it reads sit next to package.json. Run after "npm run build" ("verify" and
// "test:matrix" build first).

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { MatterbridgePlatform, type PlatformMatterbridge } from 'matterbridge';

import { matterbridge } from './helpers.js';
import type { AnsiLogger } from 'matterbridge/logger';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { name: string; main: string; type: string };

test('package.json names an ES module entry point that the build produced', () => {
  assert.equal(pkg.type, 'module');
  assert.ok(existsSync(path.join(root, pkg.main)), `${pkg.main} exists (npm run build)`);
});

test("the built entry point's default export creates the platform", async () => {
  const plugin = (await import(pathToFileURL(path.join(root, pkg.main)).href)) as {
    default: (matterbridge: PlatformMatterbridge, log: AnsiLogger, config: Record<string, unknown>) => unknown;
  };
  assert.equal(typeof plugin.default, 'function');
  const log = { fatal() {}, error() {}, warn() {}, notice() {}, info() {}, debug() {} } as unknown as AnsiLogger;
  const config = JSON.parse(readFileSync(path.join(root, `${pkg.name}.config.json`), 'utf8')) as Record<string, unknown>;
  const platform = plugin.default(matterbridge, log, config);
  // The base class of both the dynamic and the accessory platform.
  assert.ok(platform instanceof MatterbridgePlatform);
  await platform.onShutdown('test');
});

test("the settings files Matterbridge reads are next to package.json, under the package's name", () => {
  for (const file of [`${pkg.name}.config.json`, `${pkg.name}.schema.json`]) {
    assert.ok(existsSync(path.join(root, file)), file);
  }
});
