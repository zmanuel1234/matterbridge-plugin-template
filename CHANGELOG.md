# Changelog

## 0.1.0 - unreleased

- Built on Luligu/matterbridge-plugin-template, sharing its git history, with the setup of the author's other plugins on top: the shared workflows, checks and oxlint rules, TypeScript 7, Node 22, 24 and 26, tests on Node's test runner, and a check of what Matterbridge requires of a plugin.
- A weekly job opens a pull request when Luligu's template changes.
- The example's test adds the devices to a Matter server node's aggregator, as Matterbridge does, and runs the real on and off commands: since Matterbridge 3.11.6 a command only runs on a device that is part of a node.
