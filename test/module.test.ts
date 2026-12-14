// The example platform, run against Matterbridge's real endpoint classes (Matterbridge itself is
// installed by "npm run dev:matterbridge"): created, started with and without the device
// selection, its command and attribute handlers called, configured and shut down.
// The devices it registers go into the aggregator of a real Matter server node (strict validation,
// never started), as Matterbridge does in bridge mode: since Matterbridge 3.11.6 a command only runs
// on a device that is part of a node.
//
// The tests run in order: they share one platform, as Matterbridge creates one per plugin.
// From Luligu/matterbridge-plugin-template's vitest/module.test.ts, on Node's test runner.

import './v4only.cjs'; // test-only: Matter's mDNS on IPv4, as in matterbridge-wyze-robovac-plus

import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { after, before, mock, test } from 'node:test';

import type { MatterbridgeEndpoint } from 'matterbridge';
import { AnsiLogger, LogLevel } from 'matterbridge/logger';
import { DeviceTypeId, Endpoint, Environment, ServerNode, VendorId, type ActionContext } from 'matterbridge/matter';
import { OnOff, Thermostat } from 'matterbridge/matter/clusters';
import { AggregatorEndpoint } from 'matterbridge/matter/endpoints';

import initializePlugin, { TemplatePlatform, type TemplatePlatformConfig } from '../src/module.js';
import { matterbridge } from './helpers.js';

/** The platform's log: every line it writes, by level. */
const lines: Array<[string, string]> = [];
const record = (level: string) => (message: string) => {
  lines.push([level, message]);
};
const log = Object.assign(Object.create(AnsiLogger.prototype) as AnsiLogger, {
  fatal: record('fatal'),
  error: record('error'),
  warn: record('warn'),
  notice: record('notice'),
  info: record('info'),
  debug: record('debug'),
});
const logged = (message: string) => lines.some(([, line]) => line === message);

const config: TemplatePlatformConfig = {
  name: 'matterbridge-plugin-template',
  type: 'DynamicPlatform',
  version: '1.0.0',
  whiteList: [],
  blackList: [],
  debug: false,
  unregisterOnShutdown: false,
};

/** What the platform asks Matterbridge to do with its devices. */
const added: MatterbridgeEndpoint[] = [];
let removedAll = 0;

/** The lines the devices' own loggers write (their handlers log through AnsiLogger). */
const deviceLines: string[] = [];

/** Matterbridge hands a platform these functions when it starts it (setMatterNode, private). */
interface PlatformInternals {
  setMatterNode(
    addBridgedEndpoint: (pluginName: string, device: MatterbridgeEndpoint) => Promise<void>,
    removeBridgedEndpoint: (pluginName: string, device: MatterbridgeEndpoint) => Promise<void>,
    removeAllBridgedEndpoints: (pluginName: string) => Promise<void>,
    registerVirtualDevice: (name: string, type: 'light' | 'outlet' | 'switch' | 'mounted_switch', callback: () => Promise<void>) => Promise<void>,
  ): void;
}

let platform: TemplatePlatform;

/**
 * The Matter server node and its aggregator, which the devices are added to. The node is created but
 * not started: it only binds the mDNS port (5353, shared) and sends nothing.
 */
let server: ServerNode;
let aggregator: Endpoint<AggregatorEndpoint>;

before(async () => {
  const environment = Environment.default;
  // A fresh Matter storage every run, so no state is left from the last one.
  const storage = path.join(matterbridge.matterbridgeDirectory, 'matterstorage');
  rmSync(storage, { recursive: true, force: true });
  environment.vars.set('path.root', storage);
  environment.vars.set('runtime.signals', false);
  environment.vars.set('runtime.exitcode', false);
  environment.vars.set('endpoint.validation', 'strict');
  const product = { vendorId: VendorId(0xfff1), productId: 0x8000 };
  server = await ServerNode.create({
    id: 'TemplateTest',
    environment,
    productDescription: { name: 'TemplateTest', deviceType: DeviceTypeId(0x000e), ...product },
    basicInformation: { ...product, vendorName: 'Test', productName: 'TemplateTest', nodeLabel: 'TemplateTest', hardwareVersion: 1, softwareVersion: 1 },
  });
  aggregator = new Endpoint(AggregatorEndpoint, { id: 'aggregator' });
  await server.add(aggregator);
  mock.method(AnsiLogger.prototype, 'log', (_level: LogLevel, message: string) => {
    deviceLines.push(message);
  });
});

after(async () => {
  await server?.close(); // undefined if before() failed: keep its error visible
  mock.restoreAll();
});

test('refuses a Matterbridge older than 3.11.0', () => {
  assert.throws(() => new TemplatePlatform({ ...matterbridge, matterbridgeVersion: '2.0.0' }, log, config), {
    message: 'This plugin requires Matterbridge version >= "3.11.0". Please update Matterbridge from 2.0.0 to the latest version in the frontend.',
  });
});

test('the default export creates the platform', () => {
  platform = initializePlugin(matterbridge, log, config);
  assert.ok(platform instanceof TemplatePlatform);
  (platform as unknown as PlatformInternals).setMatterNode(
    async (_plugin, device) => {
      added.push(device);
      await aggregator.add(device);
    },
    async () => undefined,
    async () => {
      removedAll++;
    },
    async () => undefined,
  );
  assert.equal(platform.matterbridge, matterbridge);
  assert.equal(platform.log, log);
  assert.equal(platform.config, config);
  assert.ok(logged('Initializing platform matterbridge-plugin-template...'));
});

test('starts with no devices when the white list selects none', async () => {
  config.whiteList = ['No devices'];
  await platform.onStart('test');
  assert.ok(logged('Starting platform matterbridge-plugin-template with reason: test...'));
  await platform.onStart();
  assert.ok(logged('Starting platform matterbridge-plugin-template with reason: no reason provided...'));
  assert.equal(added.length, 0);
});

test('starts and registers the outlet and the thermostat', async () => {
  config.whiteList = [];
  await platform.onStart('test');
  await platform.onStart();
  assert.deepEqual(
    added.map((device) => device.deviceName),
    ['Outlet', 'Thermostat'],
  );
});

test("the devices' command and attribute handlers log what happened", async () => {
  const devices = platform.getDevices();
  const outlet = devices.find((device) => device.hasClusterServer(OnOff));
  const thermostat = devices.find((device) => device.hasClusterServer(Thermostat));
  assert.ok(outlet && thermostat, 'both devices are registered');

  const offline = { fabric: undefined } as ActionContext;
  // The real commands, run by the node: the handlers log "called" before a command runs and
  // "executed" after it has, and the command switches the outlet.
  await outlet.invokeBehaviorCommand(OnOff, 'on');
  assert.equal(outlet.getAttribute(OnOff, 'onOff'), true);
  await outlet.invokeBehaviorCommand(OnOff, 'off');
  assert.equal(outlet.getAttribute(OnOff, 'onOff'), false);
  for (const line of ['Command on called on cluster onOff', 'Command off called on cluster onOff', 'Command on executed on cluster onOff', 'Command off executed on cluster onOff']) {
    assert.ok(deviceLines.includes(line), line);
  }

  const online = { fabric: 1 } as ActionContext;
  for (const [context, word] of [[offline, 'offline'], [online, 'online']] as const) {
    const events = thermostat.eventsOf('thermostat');
    events.systemMode$Changed?.emit(Thermostat.SystemMode.Off, Thermostat.SystemMode.Auto, context);
    events.occupiedCoolingSetpoint$Changed?.emit(27, 25, context);
    events.occupiedHeatingSetpoint$Changed?.emit(19, 21, context);
    for (const line of [`Attribute systemMode changed ${word} from 1 to 0`, `Attribute occupiedCoolingSetpoint changed ${word} from 25 to 27`, `Attribute occupiedHeatingSetpoint changed ${word} from 21 to 19`]) {
      assert.ok(deviceLines.includes(line), line);
    }
  }
});

test('configures its devices', async () => {
  await platform.onConfigure();
  assert.ok(logged('Configuring platform matterbridge-plugin-template...'));
  assert.ok(lines.some(([, line]) => line.startsWith('Configuring device')));
});

test('changes its log level', async () => {
  await platform.onChangeLoggerLevel(LogLevel.DEBUG);
  assert.ok(logged('onChangeLoggerLevel called with: debug'));
});

test('shuts down, and unregisters its devices only when the config says so', async () => {
  await platform.onShutdown('test');
  assert.ok(logged('Shutting down platform matterbridge-plugin-template with reason: test...'));
  assert.equal(removedAll, 0);

  config.unregisterOnShutdown = true;
  await platform.onShutdown();
  assert.ok(logged('Shutting down platform matterbridge-plugin-template with reason: no reason provided...'));
  assert.equal(removedAll, 1);
  config.unregisterOnShutdown = false;
});
