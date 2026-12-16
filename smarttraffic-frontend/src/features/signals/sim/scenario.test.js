import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FLOW, confirmedAccident, loadScenario, measurementsOf, mixOf, roadFromMeasurement, saveScenario } from './scenario.js';
import { addAccident, advance, compare, createSim, stats } from './signalSim.js';

const video = (perHour = 900) => ({
    id: 'v1', filename: 'road.mp4',
    analysis_summary: {
        traffic: {
            status: 'done', seconds: 60,
            directions: {
                up: { total: 0, classes: {}, quality: 'low', estimate: { per_hour: 0, low: 0, high: 221 } },
                down: { total: 15, classes: { car: 9, motorcycle: 3, bus: 3 }, quality: 'fair', estimate: { per_hour: perHour, low: 500, high: 1480 } },
            },
        },
    },
});

test('a counted direction becomes one road: rate, vehicle mix and where it came from', () => {
    const [m, ...others] = measurementsOf(video());
    assert.equal(others.length, 0); // nothing crossed the other way
    const road = roadFromMeasurement(video(), m);
    assert.equal(road.flow, 900);
    assert.deepEqual(road.mix, [['car', 0.6], ['bike', 0.2], ['bus', 0.2]]);
    assert.deepEqual([road.source.name, road.source.seconds, road.source.quality, road.source.capped], ['road.mp4', 60, 'fair', false]);
});

test('a rate beyond what one lane takes is capped and marked', () => {
    const road = roadFromMeasurement(video(4000), measurementsOf(video(4000))[0]);
    assert.equal(road.flow, MAX_FLOW);
    assert.equal(road.source.capped, true);
});

test('uncounted videos and empty mixes are not used', () => {
    assert.deepEqual(measurementsOf({ analysis_summary: { max_vehicles: 9 } }), []);
    assert.equal(mixOf({}), null);
});

test('only a confirmed accident can close a road', () => {
    const of = (status) => confirmedAccident({ analysis_summary: { emergency: true, accident_type: 'COLLISION', verification: { status } } });
    assert.equal(of('unavailable'), null);
    assert.equal(of('clear'), null);
    assert.equal(of('confirmed').type, 'COLLISION');
});

test('a scenario is kept per account', () => {
    const box = {};
    const storage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
    saveScenario(storage, 'a@x', { roads: { north: { flow: 900 } }, blocked: null });
    assert.equal(loadScenario(storage, 'a@x').roads.north.flow, 900);
    assert.deepEqual(loadScenario(storage, 'b@x').roads, {});
});

test('each road can have its own vehicle mix', () => {
    const flows = { north: 900, south: 900, east: 0, west: 0 };
    const sim = createSim({ flows, mixes: { north: [['bus', 1]] } });
    advance(sim, 60);
    const types = (road) => new Set([...sim.lanes[road].vehicles, ...sim.lanes[road].waiting].map((v) => v.type));
    assert.deepEqual([...types('north')], ['bus']);
    assert.ok(types('south').has('car'));
});

test('a road closed until cleared stays closed', () => {
    const sim = createSim({ flows: { north: 600, south: 0, east: 0, west: 0 } });
    addAccident(sim, 'north', Infinity);
    advance(sim, 600);
    assert.equal(sim.accident.road, 'north');
    assert.equal(stats(sim).passed, 0);
});

test('the comparison shows the timing used while a road is closed', () => {
    const flows = { north: 1700, south: 300, east: 300, west: 300 };
    const open = compare(flows, 1, 60);
    const closed = compare(flows, 1, 60, { blocked: 'north' });
    assert.ok(closed.webster.plan.NS < open.webster.plan.NS);
    assert.deepEqual(closed.fixed.plan, { NS: 30, EW: 30 });
});
