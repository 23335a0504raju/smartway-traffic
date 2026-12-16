// A feature is used only through its index.js, and shared code knows no feature.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = path.dirname(fileURLToPath(import.meta.url));
const featureOf = (file) => path.relative(src, file).match(/^features[\\/]([^\\/]+)/)?.[1];

test('features keep to their boundaries', () => {
    const broken = [];
    for (const name of fs.readdirSync(src, { recursive: true })) {
        if (!/\.jsx?$/.test(name)) continue;
        const file = path.join(src, name);
        for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\()'(\.[^']+)'/g)) {
            const resolved = path.resolve(path.dirname(file), target);
            const used = featureOf(resolved);
            const inShared = path.relative(src, file).startsWith('shared');
            const publicEntry = resolved === path.join(src, 'features', used ?? '');
            if (used && used !== featureOf(file) && (inShared || !publicEntry)) broken.push(`${name} imports ${target}`);
        }
    }
    assert.deepEqual(broken, []);
});
