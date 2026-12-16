import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    ACCIDENT_SECONDS, ROADS, SATURATION, STOP_LINE, activePlan, addAccident, addAmbulance, advance, ambulances, clearAccident, compare, createSim, lightFor, stats, websterPlan,
} from './signalSim.js';

const flows = (north, south, east, west) => ({ north, south, east, west });
const busy = flows(600, 500, 200, 150);

test('the same inputs give the same result', () => {
    assert.deepEqual(compare(busy, 5, 300), compare(busy, 5, 300));
    assert.notDeepEqual(compare(busy, 5, 300).fixed, compare(busy, 6, 300).fixed);
});

test('Webster gives the busier axis more green, and follows the formula', () => {
    const plan = websterPlan(flows(850, 400, 425, 100));
    // y = 850/1700 + 425/1700 = 0.75, L = 8, C = (1.5*8 + 5) / 0.25 = 68
    assert.equal(plan.cycle, 68);
    assert.equal(plan.NS, 40);
    assert.equal(plan.EW, 20);
    assert.equal(websterPlan(flows(1500, 0, 1500, 0)).overloaded, true);
});

test('vehicles never overlap and never run a red light', () => {
    const sim = createSim({ flows: flows(700, 700, 700, 700), seed: 3 });
    const before = new Map();
    for (let i = 0; i < 3000; i++) {
        advance(sim, 0.1);
        for (const road of ROADS) {
            let leader = null;
            for (const v of sim.lanes[road].vehicles) {
                if (leader) assert.ok(v.s <= leader.s - leader.length + 0.01, `overlap on ${road}`);
                const crossed = before.get(v.id) <= STOP_LINE && v.s > STOP_LINE + 0.5;
                if (crossed && lightFor(sim, road) === 'red') assert.ok(v.committed, `ran a red on ${road} at ${sim.time}`);
                before.set(v.id, v.s);
                leader = v;
            }
        }
    }
});

test('the saturation flow used by Webster matches the model', () => {
    const sim = createSim({ flows: flows(3600, 0, 0, 0), plan: { NS: 100000, EW: 7 }, seed: 2, priority: false });
    advance(sim, 120);
    const start = sim.finished;
    advance(sim, 600);
    const measured = (sim.finished - start) * 6;
    assert.ok(Math.abs(measured - SATURATION.paired) / SATURATION.paired < 0.12, `measured ${measured} per hour`);
});

test('Webster waits less than fixed timing when roads are uneven', () => {
    const { fixed, webster } = compare(busy);
    assert.ok(webster.wait < fixed.wait, `${webster.wait} vs ${fixed.wait}`);
});

test('a road that is never served still counts against the average', () => {
    const sim = createSim({ flows: flows(0, 0, 400, 0), plan: { NS: 100000, EW: 7 }, priority: false });
    advance(sim, 300);
    assert.equal(stats(sim).passed, 0);
    assert.ok(stats(sim).wait > 100);
});

test('an ambulance turns its road green and gets through faster', () => {
    const run = (priority) => {
        const sim = createSim({ flows: flows(300, 300, 300, 300), plan: { NS: 60, EW: 60 }, priority, seed: 4 });
        advance(sim, 10);
        addAmbulance(sim, 'east');
        advance(sim, 150);
        assert.equal(sim.ambulanceDelays.length, 1);
        return sim.ambulanceDelays[0];
    };
    assert.ok(run(true) < run(false) - 10, `${run(true)} vs ${run(false)}`);
});

test('an accident stops its lane until it is cleared', () => {
    const sim = createSim({ flows: busy, seed: 2 });
    advance(sim, 40);
    addAccident(sim, 'north');
    advance(sim, 10);
    const through = () => sim.lanes.north.vehicles.filter((v) => v.s > STOP_LINE + 1).map((v) => v.id);
    assert.deepEqual(through(), []);
    advance(sim, ACCIDENT_SECONDS - 15);
    assert.deepEqual(through(), []);
    advance(sim, 30);
    assert.equal(sim.accident, null);
    assert.ok(through().length > 0);
});

test('adapting signals take green away from the blocked road, fixed ones do not', () => {
    const flows900 = flows(800, 200, 400, 400);
    const sim = createSim({ flows: flows900, controller: 'webster' });
    const usual = activePlan(sim);
    addAccident(sim, 'north');
    assert.ok(activePlan(sim).NS < usual.NS, `${activePlan(sim).NS} vs ${usual.NS}`);
    const fixed = createSim({ flows: flows900 });
    addAccident(fixed, 'north');
    assert.deepEqual(activePlan(fixed), fixed.plan);
});

test('an ambulance stuck behind the accident does not hold the signal', () => {
    const sim = createSim({ flows: flows(0, 0, 300, 300), plan: { NS: 10, EW: 10 } });
    addAccident(sim, 'north');
    addAmbulance(sim, 'north');
    advance(sim, 60);
    assert.ok(stats(sim).passed > 0);
});

test('ambulances: the longest-waiting goes first, greens never conflict, control returns', () => {
    for (const controller of ['fixed', 'webster', 'queue']) {
        const sim = createSim({ flows: flows(500, 500, 300, 300), controller, seed: 8 });
        advance(sim, 20);
        addAmbulance(sim, 'east');
        advance(sim, 1);
        addAmbulance(sim, 'north');
        assert.deepEqual(ambulances(sim).map((a) => a.road), ['east', 'north']);
        const order = [];
        for (let i = 0; i < 1500; i++) {
            advance(sim, 0.1);
            const open = (roads) => roads.some((r) => lightFor(sim, r) !== 'red');
            assert.ok(!(open(['north', 'south']) && open(['east', 'west'])));
            for (const a of ambulances(sim)) if (a.state === 'crossing' && !order.includes(a.road)) order.push(a.road);
        }
        assert.deepEqual(order, ['east', 'north'], controller);
        assert.equal(sim.ambulanceDelays.length, 2);
        assert.equal(ambulances(sim).length, 0);
    }
});

test('a cleared road is served again by every controller', () => {
    for (const controller of ['fixed', 'webster', 'queue']) {
        const sim = createSim({ flows: flows(500, 0, 300, 300), controller, seed: 9 });
        addAccident(sim, 'north', Infinity);
        advance(sim, 120);
        const held = stats(sim).queues.north;
        assert.ok(held > 5, `${controller} held ${held}`);
        clearAccident(sim);
        advance(sim, 120);
        assert.ok(stats(sim).queues.north < held, controller);
    }
});
