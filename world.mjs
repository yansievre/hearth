#!/usr/bin/env node
// Entry point. Run `node world.mjs help`.
// WORLD_ROOT overrides where the world lives; WORLD_NOW fixes the clock (for tests).

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './lib/cli.mjs';

const root = process.env.WORLD_ROOT || dirname(fileURLToPath(import.meta.url));
const clock = process.env.WORLD_NOW ? () => new Date(process.env.WORLD_NOW) : () => new Date();

const { code, output } = run(process.argv.slice(2), { root, clock });
if (output) (code === 0 ? process.stdout : process.stderr).write(`${output}\n`);
process.exitCode = code;
