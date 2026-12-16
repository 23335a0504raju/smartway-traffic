import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addToHistory, loadHistory } from './history.js';
import { METRICS, SCENARIOS, benchmark, meanAndSpread, runScenario } from './run.js';
import { advance, changeDemand, createSim } from '../sim/signalSim.js';

const by = (id) => SCENARIOS.find((s) => s.id === id);

test('the same seed gives the same numbers', () => {
    assert.deepEqual(runScenario(by('surge'), 'queue', 2, 400), runScenario(by('surge'), 'queue', 2, 400));
});

test('every controller is given the same arrivals', () => {
    const arrived = ['fixed', 'webster', 'queue'].map((c) => runScenario(by('accident'), c, 3, 420).arrived);
    assert.equal(new Set(arrived).size, 1, arrived.join(', '));
});

test('a surge changes the arrivals but not the demand a plan was built from', () => {
    const sim = createSim({ flows: { north: 300, south: 300, east: 300, west: 300 }, controller: 'webster' });
    changeDemand(sim, 'north', 1500);
    assert.equal(sim.flows.north, 1500);
    assert.equal(sim.planFlows.north, 300);
    advance(sim, 120);
    assert.ok(sim.lanes.north.arrivals.length > sim.lanes.south.arrivals.length);
});

test('averages and spread', () => {
    assert.deepEqual(meanAndSpread([2, 4, 6]), { mean: 4, sd: 2 });
    assert.equal(meanAndSpread([]), null);
});

test('the report has every metric, compared with fixed time', () => {
    const [ambulance] = benchmark({ scenarios: [by('ambulance')], seeds: 2, duration: 250 });
    for (const metric of METRICS) assert.ok(ambulance.results.queue[metric.id], metric.id);
    assert.equal(ambulance.results.fixed.wait.change, 0);
});

test('history keeps the last ten runs of each account', () => {
    const box = {};
    const storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
    for (let i = 0; i < 12; i++) addToHistory(storage, 'a@x', { at: i });
    assert.equal(loadHistory(storage, 'a@x').length, 10);
    assert.equal(loadHistory(storage, 'a@x')[0].at, 11);
    assert.deepEqual(loadHistory(storage, 'b@x'), []);
});
