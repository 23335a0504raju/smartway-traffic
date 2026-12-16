// A module is used only through its index.js, and shared code knows no module.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src', import.meta.url));
const moduleOf = (file) => path.relative(src, file).match(/^modules[\\/]([^\\/]+)/)?.[1];

test('modules keep to their boundaries', () => {
    const broken = [];
    for (const name of fs.readdirSync(src, { recursive: true })) {
        if (!name.endsWith('.js')) continue;
        const file = path.join(src, name);
        for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(/from\s+'(\.[^']+)'/g)) {
            const resolved = path.resolve(path.dirname(file), target);
            const used = moduleOf(resolved);
            const inShared = path.relative(src, file).startsWith('shared');
            if (used && used !== moduleOf(file) && (inShared || path.basename(resolved) !== 'index.js')) {
                broken.push(`${name} imports ${target}`);
            }
        }
    }
    assert.deepEqual(broken, []);
});
