// Shared by the tests: a Matterbridge as a platform sees it, with its folders under .cache/test.

import path from 'node:path';

import type { PlatformMatterbridge } from 'matterbridge';
import { VendorId } from 'matterbridge/matter';

const home = path.join('.cache', 'test', 'matterbridge-plugin-template');

/** What Matterbridge gives a platform when it creates it (PlatformMatterbridge). */
export const matterbridge: PlatformMatterbridge = {
  systemInformation: {
    interfaceName: 'eth0',
    macAddress: 'aa:bb:cc:dd:ee:ff',
    ipv4Address: '192.0.2.1',
    ipv6Address: '2001:db8::1',
    osRelease: 'x.y.z',
    nodeVersion: '22.10.0',
    hostname: 'matterbridge',
    user: 'test',
    osType: 'Linux',
    osPlatform: 'linux',
    osArch: 'x64',
    totalMemory: '0 B',
    freeMemory: '0 B',
    constrainedMemory: '0 B',
    systemUptime: '0s',
    processUptime: '0s',
    cpuUsage: '0%',
    processCpuUsage: '0%',
    rss: '0 B',
    heapTotal: '0 B',
    heapUsed: '0 B',
  },
  uuid: '00000000-0000-0000-0000-000000000000',
  rootDirectory: home,
  homeDirectory: home,
  matterbridgeDirectory: path.join(home, '.matterbridge'),
  matterbridgePluginDirectory: path.join(home, 'Matterbridge'),
  matterbridgeCertDirectory: path.join(home, '.mattercert'),
  globalModulesDirectory: path.join(home, 'node_modules'),
  matterbridgeVersion: '3.11.0',
  matterbridgeLatestVersion: '3.11.0',
  matterbridgeDevVersion: '3.11.0',
  frontendVersion: '3.0.0',
  bridgeMode: 'bridge',
  restartMode: 'docker',
  virtualMode: 'mounted_switch',
  aggregatorVendorId: VendorId(0xfff1),
  aggregatorVendorName: 'Matterbridge',
  aggregatorProductId: 0x8000,
  aggregatorProductName: 'Matterbridge Test Aggregator',
};
