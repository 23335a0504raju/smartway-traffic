import assert from 'node:assert/strict';
import { test } from 'node:test';
import { poseAt } from './path.js';
import { BOX, CROSSING, ROADS, STOP_LINE } from '../sim/signalSim.js';

const near = (a, b, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.01, `${what}: ${a} vs ${b}`));

test('a vehicle moves smoothly through the junction, whichever way it goes', () => {
    for (const road of ROADS) {
        for (const turn of ['left', 'straight', 'right']) {
            let [x, z] = poseAt(road, turn, 0);
            for (let s = 0.5; s < 180; s += 0.5) {
                const [nx, nz] = poseAt(road, turn, s);
                assert.ok(Math.hypot(nx - x, nz - z) < 0.51, `${road} ${turn} jumps at ${s}`);
                [x, z] = [nx, nz];
            }
        }
    }
});

test('turns leave on the correct side of the other road', () => {
    const out = (turn) => poseAt('north', turn, STOP_LINE + CROSSING[turn] + 20);
    near(out('left').slice(0, 2), [BOX + 20, -3.5], 'left');
    near(out('right').slice(0, 2), [-BOX - 20, 3.5], 'right');
    near(out('straight').slice(0, 2), [3.5, -BOX + 34], 'straight');
});
