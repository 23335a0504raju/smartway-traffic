import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTROLLERS, FAIR_GREEN, PHASINGS, MAX_GREEN, MAX_WAIT, MIN_GREEN, ALL_RED, YELLOW } from './index.js';
import { ROADS, addAccident, advance, compare, createSim, lightFor, observe } from '../sim/signalSim.js';

const road = (queue = 0, extra = {}) => ({ queue, approaching: 0, longestWait: queue ? 10 : 0, arrivalRate: 0, ...extra });
const seen = (elapsed, north, east, blocked = null) => ({
    signal: { phase: 'NS', elapsed }, blocked, phasing: PHASINGS.paired,
    roads: { north: road(...north), south: road(), east: road(...east), west: road() },
});
const { greenDone } = CONTROLLERS.queue;

test('never changes before the minimum green', () => {
    assert.equal(greenDone(seen(MIN_GREEN - 1, [0], [20])), false);
    assert.equal(greenDone(seen(MIN_GREEN, [0], [20])), true);
});

test('rests in green while the other side is empty', () => {
    assert.equal(greenDone(seen(500, [0], [0])), false);
});

test('a slightly longer queue on the other side is not enough to change', () => {
    assert.equal(greenDone(seen(20, [6], [8])), false);
    assert.equal(greenDone(seen(20, [2], [18])), true);
});

test('a quiet road is served after the maximum wait or green', () => {
    assert.equal(greenDone(seen(30, [30], [1])), false);
    assert.equal(greenDone(seen(30, [30], [1, { longestWait: MAX_WAIT }])), true);
    // but not before the current queue has had a fair turn
    assert.equal(greenDone(seen(FAIR_GREEN - 1, [30], [1, { longestWait: MAX_WAIT }])), false);
    assert.equal(greenDone(seen(MAX_GREEN, [30], [1])), true);
});

test('a closed road is not demand', () => {
    assert.equal(greenDone(seen(20, [2], [20], 'east')), false);
    assert.equal(greenDone(seen(20, [20], [1], 'north')), true);
});

test('in the model: safe changes, and a quiet road still gets its turn', () => {
    const sim = createSim({ flows: { north: 900, south: 900, east: 60, west: 0 }, controller: 'queue', seed: 5 });
    const stages = [];
    let longest = 0;
    for (let i = 0; i < 9000; i++) {
        advance(sim, 0.1);
        const { stage, phase } = sim.signal;
        if (stages.at(-1)?.stage !== stage) stages.push({ stage, phase, at: sim.time });
        longest = Math.max(longest, observe(sim).roads.east.longestWait);
        // the two axes are never open together
        const open = (roads) => roads.some((r) => lightFor(sim, r) !== 'red');
        assert.ok(!(open(ROADS.slice(0, 2)) && open(ROADS.slice(2))), `both axes open at ${sim.time}`);
    }
    // green, then yellow, then all red, then green again
    for (let i = 1; i < stages.length; i++) {
        const [before, after] = [stages[i - 1], stages[i]];
        assert.equal(after.stage, { green: 'yellow', yellow: 'allred', allred: 'green' }[before.stage]);
        const lasted = after.at - before.at;
        const least = { green: MIN_GREEN, yellow: YELLOW, allred: ALL_RED }[before.stage];
        assert.ok(lasted >= least - 0.15, `${before.stage} lasted ${lasted}`);
    }
    assert.ok(longest > 0 && longest < MAX_WAIT + 20, `east waited ${longest}`);
});

test('the queue controller reacts to a closed road and serves the rest', () => {
    const sim = createSim({ flows: { north: 600, south: 0, east: 400, west: 400 }, controller: 'queue' });
    addAccident(sim, 'north', Infinity);
    advance(sim, 300);
    assert.equal(sim.signal.phase, 'EW');
});

test('all three run the same arrivals', () => {
    const results = compare({ north: 500, south: 500, east: 200, west: 200 }, 3, 300);
    assert.deepEqual(Object.keys(results), ['fixed', 'webster', 'queue']);
    for (const r of Object.values(results)) assert.ok(r.passed > 50);
});
