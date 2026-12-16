import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    ALL_RED, CONTROLLERS, CROSSING, PATH_END, PHASINGS, ROADS, STOP_LINE, addAccident, addAmbulance, advance, createSim, lightFor, stats, websterPlan,
} from './signalSim.js';

const busy = { north: 500, south: 450, east: 350, west: 300 };
const everyone = (sim) => ROADS.flatMap((road) => [...sim.lanes[road].vehicles, ...sim.lanes[road].waiting]);

test('with one road at a time, vehicles go left, straight and right', () => {
    const sim = createSim({ flows: busy, phasing: 'single', seed: 2 });
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
        advance(sim, 1);
        for (const v of everyone(sim)) seen.add(v.turn);
    }
    assert.deepEqual([...seen].sort(), ['left', 'right', 'straight']);
    const left = everyone(sim).find((v) => v.turn === 'left');
    if (left) assert.equal(left.end, PATH_END - CROSSING.straight + CROSSING.left);
});

test('opposite roads together means straight-through only', () => {
    const sim = createSim({ flows: busy, phasing: 'paired', seed: 2 });
    advance(sim, 200);
    assert.deepEqual([...new Set(everyone(sim).map((v) => v.turn))], ['straight']);
});

test('both phasings get the same arrivals', () => {
    const arrived = ['single', 'paired'].map((phasing) => {
        const sim = createSim({ flows: busy, phasing, seed: 3 });
        advance(sim, 400);
        return stats(sim).arrived;
    });
    assert.equal(arrived[0], arrived[1]);
});

test('only one road is ever open, through every change, under every controller', () => {
    for (const controller of Object.keys(CONTROLLERS)) {
        const sim = createSim({ flows: busy, phasing: 'single', controller, seed: 6 });
        const served = new Set();
        let redSince = null;
        let previous = 'north';
        for (let i = 0; i < 4000; i++) {
            advance(sim, 0.1);
            if (i === 1500) addAmbulance(sim, 'west');
            const open = ROADS.filter((road) => lightFor(sim, road) !== 'red');
            assert.ok(open.length <= 1, `${controller}: ${open} open at ${sim.time}`);
            if (!open.length) redSince ??= sim.time;
            else {
                served.add(open[0]);
                if (open[0] !== previous) {
                    assert.ok(redSince !== null && sim.time - redSince >= ALL_RED - 0.15, `${controller}: no all-red before ${open[0]}`);
                    previous = open[0];
                }
                redSince = null;
            }
        }
        assert.deepEqual([...served].sort(), [...ROADS].sort(), controller);
        assert.equal(sim.ambulanceDelays.length, 1, controller);
    }
});

test('nobody runs a red while turning is allowed', () => {
    const sim = createSim({ flows: busy, phasing: 'single', controller: 'queue', seed: 4 });
    const before = new Map();
    for (let i = 0; i < 3000; i++) {
        advance(sim, 0.1);
        for (const road of ROADS) {
            for (const v of sim.lanes[road].vehicles) {
                if (before.get(v.id) <= STOP_LINE && v.s > STOP_LINE + 0.5 && lightFor(sim, road) === 'red') {
                    assert.ok(v.committed, `ran a red on ${road} at ${sim.time}`);
                }
                before.set(v.id, v.s);
            }
        }
    }
});

test('Webster gives each road green by its own demand, and none to a closed one', () => {
    const flows = { north: 600, south: 300, east: 200, west: 100 };
    const plan = websterPlan(flows, PHASINGS.single);
    assert.ok(plan.north > plan.south && plan.south > plan.east && plan.east >= plan.west);
    const closed = websterPlan(flows, PHASINGS.single, 'north');
    assert.ok(closed.cycle < plan.cycle);
});

test('a closed road is passed over by the controllers that can react', () => {
    for (const controller of ['webster', 'queue']) {
        const sim = createSim({ flows: busy, phasing: 'single', controller, seed: 7 });
        advance(sim, 30);
        addAccident(sim, 'east', Infinity);
        advance(sim, 30);
        for (let i = 0; i < 200; i++) {
            advance(sim, 1);
            assert.notEqual(sim.signal.phase, 'east', controller);
        }
    }
});
