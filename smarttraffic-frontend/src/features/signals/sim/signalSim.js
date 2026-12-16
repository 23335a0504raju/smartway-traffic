// A four-way junction, simulated. No drawing here, so it can be tested and also run
// ahead of the screen to compare signal controllers. The same inputs give the same result.
// Units: metres and seconds. Traffic keeps left.
// Who gets the green is decided in ../controllers; safety timing is enforced here.
import { ALL_RED, CONTROLLERS, PHASINGS, ROADS, YELLOW, phaseOf } from '../controllers/index.js';

export { ALL_RED, CONTROLLERS, PHASINGS, ROADS, SATURATION, YELLOW, phaseOf, websterPlan } from '../controllers/index.js';

export const STOP_LINE = 90; // metres from where a vehicle enters
export const PATH_END = 184; // where a vehicle going straight leaves, past the junction
export const BOX = 7; // the junction reaches this far from its middle
// metres driven inside the junction: a left turn is short, a right turn crosses over
export const CROSSING = { straight: 2 * BOX, left: (Math.PI / 2) * 3.5, right: (Math.PI / 2) * 10.5 };
const TURN_SPEED = { left: 6, right: 8 };
export const TURN_SHARE = { left: 0.2, right: 0.2 }; // of the vehicles, where turns are allowed
const STEP = 0.1;
const PRIORITY_MIN_GREEN = 5; // shortest green cut short for an ambulance
export const ACCIDENT_SECONDS = 90; // how long a crash blocks its lane before it is cleared

export const VEHICLES = {
    car: { length: 4.5, speed: 13.9, accel: 2.2 },
    bike: { length: 2, speed: 12.5, accel: 2.8 },
    bus: { length: 11, speed: 11.1, accel: 1.3 },
    truck: { length: 8.5, speed: 11.1, accel: 1.2 },
    ambulance: { length: 6, speed: 16, accel: 2.5 },
};
const MIX = [['car', 0.68], ['bike', 0.17], ['bus', 0.08], ['truck', 0.07]];

const QUEUED_BELOW = 2; // m/s
const RATE_WINDOW = 60; // seconds of arrivals a controller can have observed

/** Small seeded random generator, so every run can be repeated. */
function random(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function createSim({ flows, controller = 'fixed', phasing = 'paired', plan, seed = 1, priority = true, mixes = {} }) {
    const chosen = PHASINGS[phasing];
    const lanes = Object.fromEntries(ROADS.map((road, i) => {
        // each road has its own generators, so arrivals do not depend on the signals
        const next = random(seed * 97 + i);
        const turns = random(seed * 193 + i);
        return [road, { road, next, turns, mix: mixes[road] || MIX, vehicles: [], waiting: [], arrivals: [], arrival: null }];
    }));
    const sim = {
        time: 0, flows: { ...flows }, planFlows: { ...flows }, controller, phasing: chosen,
        plan: { ...(plan || chosen.fixedPlan) }, priority, accident: null,
        signal: { phase: chosen.phases[0], stage: 'green', elapsed: 0 },
        lanes, nextId: 1, finished: 0, delayFinished: 0, travelFinished: 0, stops: 0, maxQueue: 0, ambulanceDelays: [],
    };
    for (const lane of Object.values(lanes)) lane.arrival = gap(sim, lane);
    return sim;
}

/** Seconds until the next arrival (Poisson arrivals). */
function gap(sim, lane) {
    const flow = sim.flows[lane.road];
    return flow > 0 ? -Math.log(1 - lane.next()) * (3600 / flow) : Infinity;
}

export function setMix(sim, road, mix) {
    sim.lanes[road].mix = mix || MIX;
}

export function setFlow(sim, road, flow) {
    sim.planFlows[road] = flow;
    changeDemand(sim, road, flow);
}

/** Traffic that changes without anyone re-planning for it. */
export function changeDemand(sim, road, flow) {
    sim.flows[road] = flow;
    const lane = sim.lanes[road];
    lane.arrival = sim.time + gap(sim, lane);
}

function pickType(mix, value) {
    let total = 0;
    for (const [type, share] of mix) {
        total += share;
        if (value < total) return type;
    }
    return 'car';
}

const newVehicle = (sim, type, turn = 'straight') => ({
    id: sim.nextId++, type, ...VEHICLES[type], turn, end: PATH_END - CROSSING.straight + CROSSING[turn],
    arrived: sim.time, s: 0, v: 0, committed: false,
});

/** Which way the next arrival is going. Drawn even when unused, so phasings stay comparable. */
function pickTurn(sim, lane) {
    const value = lane.turns();
    if (!sim.phasing.turns) return 'straight';
    return value < TURN_SHARE.left ? 'left' : value < TURN_SHARE.left + TURN_SHARE.right ? 'right' : 'straight';
}

export function addAmbulance(sim, road) {
    // ahead of those still waiting to enter
    sim.lanes[road].waiting.unshift(newVehicle(sim, 'ambulance'));
}

/** A crash inside the junction, on the path of one road. That lane cannot move until it is cleared. */
export function addAccident(sim, road, seconds = ACCIDENT_SECONDS) {
    sim.accident = { road, until: sim.time + seconds };
}

export function clearAccident(sim) {
    sim.accident = null;
}

/** What a controller is allowed to know: things detectors at the junction could tell it. */
export function observe(sim) {
    const window = Math.max(10, Math.min(RATE_WINDOW, sim.time));
    const roads = Object.fromEntries(ROADS.map((road) => {
        const lane = sim.lanes[road];
        let queue = lane.waiting.length;
        let approaching = 0;
        let since = lane.waiting.length ? Math.min(...lane.waiting.map((v) => v.arrived)) : sim.time;
        for (const v of lane.vehicles) {
            if (v.s > STOP_LINE + 1) continue;
            if (v.stoppedAt !== undefined) since = Math.min(since, v.stoppedAt);
            if (v.v < QUEUED_BELOW) queue++;
            else approaching++; // moving, anywhere on the approach
        }
        const arrivalRate = lane.arrivals.filter((t) => t > sim.time - RATE_WINDOW).length / window;
        return [road, { queue, approaching, longestWait: sim.time - since, arrivalRate }];
    }));
    return {
        time: sim.time,
        // half a step of slack, so a 30 s green is 30 s despite rounding
        signal: { phase: sim.signal.phase, elapsed: sim.signal.elapsed + STEP / 2 },
        phasing: sim.phasing, flows: sim.planFlows, fixedPlan: sim.plan, blocked: sim.accident?.road ?? null, roads,
    };
}

/** The green times in force, or null for a controller that has no plan. */
export function activePlan(sim) {
    return CONTROLLERS[sim.controller].plan({
        phasing: sim.phasing, flows: sim.planFlows, fixedPlan: sim.plan, blocked: sim.accident?.road ?? null,
    });
}

/** Every ambulance still on its way, the one that has been there longest first. */
export function ambulances(sim) {
    const found = [];
    for (const lane of Object.values(sim.lanes)) {
        for (const [vehicles, entered] of [[lane.vehicles, true], [lane.waiting, false]]) {
            for (const v of vehicles) {
                if (v.type !== 'ambulance') continue;
                const state = !entered ? 'queued' : v.s < STOP_LINE ? 'approaching' : 'crossing';
                found.push({
                    id: v.id, road: lane.road, state,
                    toLine: Math.max(0, STOP_LINE - v.s),
                    for: sim.time - v.arrived,
                    // a green light cannot help an ambulance stuck behind a crash
                    stuck: sim.accident?.road === lane.road && v.s < STOP_LINE,
                });
            }
        }
    }
    return found.sort((a, b) => b.for - a.for);
}

/**
 * The phase that needs the green for an ambulance, if any. With several, the one
 * that has been there longest goes first. Changes still pass through yellow and all-red.
 */
export function priorityPhase(sim) {
    if (!sim.priority) return null;
    const first = ambulances(sim).find((a) => !a.stuck && a.state !== 'crossing');
    return first ? phaseOf(sim.phasing, first.road) : null;
}

export function lightFor(sim, road) {
    if (sim.signal.stage === 'allred' || !sim.phasing.roads[sim.signal.phase].includes(road)) return 'red';
    return sim.signal.stage;
}

function stepSignal(sim) {
    const s = sim.signal;
    s.elapsed += STEP;
    const wanted = priorityPhase(sim);
    const done = (limit) => s.elapsed >= limit - STEP / 2;
    if (s.stage === 'green') {
        const change = wanted
            ? wanted !== s.phase && done(PRIORITY_MIN_GREEN)
            : CONTROLLERS[sim.controller].greenDone(observe(sim));
        if (change) Object.assign(s, { stage: 'yellow', elapsed: 0 });
    } else if (s.stage === 'yellow') {
        if (done(YELLOW)) Object.assign(s, { stage: 'allred', elapsed: 0 });
    } else if (done(ALL_RED)) {
        const phase = wanted || CONTROLLERS[sim.controller].next(observe(sim));
        Object.assign(s, { stage: 'green', elapsed: 0, phase });
    }
}

/** A turning vehicle slows in time to take the corner; otherwise it keeps its own top speed. */
function targetSpeed(v) {
    if (v.turn === 'straight' || v.s > STOP_LINE + CROSSING[v.turn]) return v.speed;
    const before = Math.max(0, STOP_LINE - v.s);
    return Math.min(v.speed, Math.sqrt(TURN_SPEED[v.turn] ** 2 + 3 * before));
}

/** Acceleration behind an obstacle `distance` ahead moving at `speed` (Intelligent Driver Model). */
function accelerate(v, distance, speed) {
    const free = 1 - (v.v / targetSpeed(v)) ** 4;
    if (distance === Infinity) return v.accel * free;
    const wanted = 2 + Math.max(0, v.v * 1.1 + (v.v * (v.v - speed)) / (2 * Math.sqrt(v.accel * 3)));
    return v.accel * (free - (wanted / Math.max(distance, 0.1)) ** 2);
}

function stepLane(sim, lane) {
    if (sim.time >= lane.arrival) {
        lane.waiting.push(newVehicle(sim, pickType(lane.mix, lane.next()), pickTurn(sim, lane)));
        lane.arrivals.push(sim.time);
        while (lane.arrivals[0] <= sim.time - RATE_WINDOW) lane.arrivals.shift();
        lane.arrival += gap(sim, lane);
    }
    const last = lane.vehicles.at(-1);
    if (lane.waiting.length && (!last || last.s - last.length > 8)) {
        const v = lane.waiting.shift();
        v.v = last ? Math.min(last.v, v.speed) : v.speed;
        lane.vehicles.push(v);
    }

    const light = lightFor(sim, lane.road);
    const blocked = sim.accident?.road === lane.road;
    let leader = null;
    for (const v of lane.vehicles) {
        let a = leader ? accelerate(v, leader.s - leader.length - v.s, leader.v) : accelerate(v, Infinity, 0);
        const toLine = STOP_LINE - v.s;
        if (light === 'green') v.committed = false;
        // on yellow, carry on if stopping would take hard braking
        else if (light === 'yellow' && toLine < (v.v * v.v) / (2 * 3.5)) v.committed = true;
        if (light !== 'green' && !v.committed && toLine > -0.5) a = Math.min(a, accelerate(v, toLine + 1.5, 0));
        // nobody drives into a crash, unless already too close to stop
        if (blocked && toLine > (v.v * v.v) / (2 * 8) - 0.5) a = Math.min(a, accelerate(v, toLine + 1.5, 0));
        v.a = Math.max(a, -9);
        leader = v;
    }
    for (const v of lane.vehicles) {
        v.v = Math.max(0, v.v + v.a * STEP);
        v.s += v.v * STEP;
        if (v.stoppedAt === undefined && v.v < QUEUED_BELOW && v.s <= STOP_LINE + 1) v.stoppedAt = sim.time;
        // a stop counts again only after getting properly moving
        if (!v.halted && v.v < 0.5) {
            v.halted = true;
            sim.stops++;
        } else if (v.halted && v.v > 3) v.halted = false;
    }
    // turning changes the length of the way out, so they do not always leave in order
    const gone = lane.vehicles.filter((v) => v.s >= v.end);
    if (gone.length) lane.vehicles = lane.vehicles.filter((v) => v.s < v.end);
    for (const v of gone) {
        const delay = Math.max(0, sim.time - v.arrived - v.end / v.speed);
        sim.finished++;
        sim.delayFinished += delay;
        sim.travelFinished += sim.time - v.arrived;
        if (v.type === 'ambulance') sim.ambulanceDelays.push(delay);
    }
}

/** Moves the simulation forward by `seconds`, in fixed small steps. */
export function advance(sim, seconds) {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i++) {
        sim.time += STEP;
        if (sim.accident && sim.time >= sim.accident.until) clearAccident(sim);
        stepSignal(sim);
        for (const road of ROADS) stepLane(sim, sim.lanes[road]);
        if (i % 10 === 0) sim.maxQueue = Math.max(sim.maxQueue, ...ROADS.map((road) => queueOn(sim.lanes[road])));
    }
    sim.time = Math.round(sim.time * 10) / 10;
}

/** Vehicles standing before the stop line, or still waiting to get onto the road. */
const queueOn = (lane) => lane.waiting.length + lane.vehicles.filter((v) => v.s <= STOP_LINE + 1 && v.v < QUEUED_BELOW).length;

/**
 * Average delay counts every vehicle that has arrived, including those still queued,
 * so a plan cannot look good by never letting a road through.
 */
export function stats(sim) {
    let delay = sim.delayFinished;
    let count = sim.finished;
    const queues = {};
    const emergency = [...sim.ambulanceDelays];
    for (const road of ROADS) {
        const lane = sim.lanes[road];
        for (const v of [...lane.vehicles, ...lane.waiting]) {
            const waited = Math.max(0, sim.time - v.arrived - v.s / v.speed);
            delay += waited;
            count++;
            if (v.type === 'ambulance') emergency.push(waited);
        }
        queues[road] = queueOn(lane);
    }
    return {
        wait: count ? delay / count : 0,
        passed: sim.finished,
        arrived: count,
        travel: sim.finished ? sim.travelFinished / sim.finished : null,
        stops: count ? sim.stops / count : 0,
        maxQueue: sim.maxQueue,
        throughput: sim.time ? (sim.finished * 3600) / sim.time : 0,
        emergencyWait: emergency.length ? emergency.reduce((a, b) => a + b, 0) / emergency.length : null,
        queues,
    };
}

/** Runs the same traffic under every controller. */
export function compare(flows, seed = 1, seconds = 900, { mixes, blocked, phasing } = {}) {
    return Object.fromEntries(Object.keys(CONTROLLERS).map((controller) => {
        const sim = createSim({ flows, controller, phasing, seed, mixes });
        if (blocked) addAccident(sim, blocked, Infinity);
        advance(sim, seconds);
        return [controller, { plan: activePlan(sim), ...stats(sim) }];
    }));
}
