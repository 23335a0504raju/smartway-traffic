// A four-way junction, simulated. No drawing here, so it can be tested and also run
// ahead of the screen to compare signal plans. The same inputs give the same result.
// Units: metres and seconds. Traffic keeps left and goes straight through.

export const ROADS = ['north', 'south', 'east', 'west'];
export const AXIS = { north: 'NS', south: 'NS', east: 'EW', west: 'EW' };

export const STOP_LINE = 90; // metres from where a vehicle enters
export const PATH_END = 184; // where it leaves, past the junction
export const YELLOW = 3;
export const ALL_RED = 2;
export const FIXED_PLAN = { NS: 30, EW: 30 };
const STEP = 0.1;
const MIN_GREEN = 7;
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

// Measured from this model: vehicles per hour that cross one lane on a steady green.
export const SATURATION = 1700;
// per phase: getting a queue moving, plus the all-red gap
const LOST_PER_PHASE = 4;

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

/**
 * Webster's method. `flows` are vehicles per hour on each road. The optimum cycle is
 * C = (1.5L + 5) / (1 - Y), and green time is shared by each axis's busiest road.
 */
export function websterPlan(flows) {
    const y = {
        NS: Math.max(flows.north, flows.south) / SATURATION,
        EW: Math.max(flows.east, flows.west) / SATURATION,
    };
    const Y = y.NS + y.EW;
    const lost = 2 * LOST_PER_PHASE;
    const cycle = Y >= 0.93 ? 120 : Math.min(120, Math.max(30, (1.5 * lost + 5) / (1 - Y)));
    const share = (axis) => Math.max(MIN_GREEN, Math.round((cycle - lost) * (Y ? y[axis] / Y : 0.5)));
    return { NS: share('NS'), EW: share('EW'), cycle: Math.round(cycle), ratio: Y, overloaded: Y >= 0.93 };
}

/** `adapt` lets the signals re-time themselves while an accident blocks a lane. */
export function createSim({ flows, plan = FIXED_PLAN, seed = 1, priority = true, adapt = false, mixes = {} }) {
    const lanes = Object.fromEntries(ROADS.map((road, i) => {
        // each road has its own generator, so arrivals do not depend on the signal plan
        const next = random(seed * 97 + i);
        return [road, { road, next, mix: mixes[road] || MIX, vehicles: [], waiting: [], arrival: null }];
    }));
    const sim = {
        time: 0, flows: { ...flows }, plan: { NS: plan.NS, EW: plan.EW }, priority, adapt, accident: null,
        signal: { axis: 'NS', stage: 'green', elapsed: 0 },
        lanes, nextId: 1, finished: 0, delayFinished: 0, ambulanceDelays: [],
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

const newVehicle = (sim, type) => ({
    id: sim.nextId++, type, ...VEHICLES[type], arrived: sim.time, s: 0, v: 0, committed: false,
});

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

/** The green times in force: re-worked without the blocked road if the signals adapt. */
export function activePlan(sim) {
    if (!sim.adapt || !sim.accident) return sim.plan;
    return websterPlan({ ...sim.flows, [sim.accident.road]: 0 });
}

/** The axis an approaching ambulance needs, if any. */
export function priorityAxis(sim) {
    if (!sim.priority) return null;
    for (const lane of Object.values(sim.lanes)) {
        // a green light cannot help an ambulance stuck behind a crash
        if (sim.accident?.road === lane.road) continue;
        const needs = [...lane.vehicles, ...lane.waiting].some((v) => v.type === 'ambulance' && v.s < STOP_LINE);
        if (needs) return AXIS[lane.road];
    }
    return null;
}

export function lightFor(sim, road) {
    if (sim.signal.stage === 'allred' || AXIS[road] !== sim.signal.axis) return 'red';
    return sim.signal.stage;
}

function stepSignal(sim) {
    const s = sim.signal;
    s.elapsed += STEP;
    const wanted = priorityAxis(sim);
    const done = (limit) => s.elapsed >= limit - STEP / 2;
    if (s.stage === 'green') {
        const change = wanted
            ? wanted !== s.axis && done(PRIORITY_MIN_GREEN)
            : done(activePlan(sim)[s.axis]);
        if (change) Object.assign(s, { stage: 'yellow', elapsed: 0 });
    } else if (s.stage === 'yellow') {
        if (done(YELLOW)) Object.assign(s, { stage: 'allred', elapsed: 0 });
    } else if (done(ALL_RED)) {
        Object.assign(s, { stage: 'green', elapsed: 0, axis: wanted || (s.axis === 'NS' ? 'EW' : 'NS') });
    }
}

/** Acceleration behind an obstacle `distance` ahead moving at `speed` (Intelligent Driver Model). */
function accelerate(v, distance, speed) {
    const free = 1 - (v.v / v.speed) ** 4;
    if (distance === Infinity) return v.accel * free;
    const wanted = 2 + Math.max(0, v.v * 1.1 + (v.v * (v.v - speed)) / (2 * Math.sqrt(v.accel * 3)));
    return v.accel * (free - (wanted / Math.max(distance, 0.1)) ** 2);
}

function stepLane(sim, lane) {
    if (sim.time >= lane.arrival) {
        lane.waiting.push(newVehicle(sim, pickType(lane.mix, lane.next())));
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
    }
    while (lane.vehicles.length && lane.vehicles[0].s >= PATH_END) {
        const v = lane.vehicles.shift();
        const delay = Math.max(0, sim.time - v.arrived - PATH_END / v.speed);
        sim.finished++;
        sim.delayFinished += delay;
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
    }
    sim.time = Math.round(sim.time * 10) / 10;
}

/**
 * Average delay counts every vehicle that has arrived, including those still queued,
 * so a plan cannot look good by never letting a road through.
 */
export function stats(sim) {
    let delay = sim.delayFinished;
    let count = sim.finished;
    const queues = {};
    for (const road of ROADS) {
        const lane = sim.lanes[road];
        for (const v of [...lane.vehicles, ...lane.waiting]) {
            delay += Math.max(0, sim.time - v.arrived - v.s / v.speed);
            count++;
        }
        queues[road] = lane.waiting.length + lane.vehicles.filter((v) => v.s <= STOP_LINE + 1 && v.v < 2).length;
    }
    return { wait: count ? delay / count : 0, passed: sim.finished, queues };
}

/** Runs the same traffic under fixed timing and under Webster's plan. */
export function compare(flows, seed = 1, seconds = 900, { mixes, blocked } = {}) {
    const run = (plan, adapt) => {
        const sim = createSim({ flows, plan, seed, mixes, adapt });
        if (blocked) addAccident(sim, blocked, Infinity);
        advance(sim, seconds);
        // the plan actually in force, which differs while a road is closed
        return { plan: activePlan(sim), ...stats(sim) };
    };
    return { fixed: run(FIXED_PLAN, false), webster: run(websterPlan(flows), true) };
}
