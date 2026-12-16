// Queue-based adaptive control: decides from what is on the roads right now whether
// the current green is still the better use of the junction, and who goes next. It has
// no cycle and no plan. Changing costs yellow and all-red time, so another phase has
// to be clearly ahead, and nobody is left waiting beyond a limit.
import { phaseAfter } from './phasing.js';
import { MIN_GREEN } from './timing.js';

export const MAX_GREEN = 60; // the longest one phase keeps the green while others wait
export const MAX_WAIT = 120; // somebody who has stood this long is served soon
export const FAIR_GREEN = 25; // even then, the current queue gets at least this long
const CLEARLY_MORE = 4; // another phase's score must beat ours by this factor
const AND_BY = 4; // plus this many vehicles, so small queues do not flip the lights
const LOOK_AHEAD = 5; // seconds of further arrivals counted as demand

function demand(seen, phase) {
    let present = 0;
    let rate = 0;
    let longestWait = 0;
    for (const road of seen.phasing.roads[phase]) {
        if (road === seen.blocked) continue; // a closed road cannot move, so it is not demand
        const r = seen.roads[road];
        present += r.queue + r.approaching;
        rate += r.arrivalRate;
        longestWait = Math.max(longestWait, r.longestWait);
    }
    return { phase, present, longestWait, score: present + rate * LOOK_AHEAD + longestWait / 10 };
}

const others = (seen) => seen.phasing.phases
    .filter((phase) => phase !== seen.signal.phase)
    .map((phase) => demand(seen, phase))
    .filter((d) => d.present);

function greenDone(seen) {
    const { phase, elapsed } = seen.signal;
    if (elapsed < MIN_GREEN) return false;
    const waiting = others(seen);
    if (!waiting.length) return false; // rest in green
    const ours = demand(seen, phase);
    if (!ours.present) return true; // nothing left to serve here
    if (elapsed >= MAX_GREEN) return true;
    if (elapsed >= FAIR_GREEN && waiting.some((d) => d.longestWait >= MAX_WAIT)) return true;
    return waiting.some((d) => d.score > ours.score * CLEARLY_MORE + AND_BY);
}

/** Whoever has waited too long, longest first; otherwise the phase with the most demand. */
function next(seen) {
    const waiting = others(seen);
    if (!waiting.length) return phaseAfter(seen.phasing, seen.signal.phase, seen.blocked);
    const overdue = waiting.filter((d) => d.longestWait >= MAX_WAIT).sort((a, b) => b.longestWait - a.longestWait);
    return (overdue[0] || waiting.sort((a, b) => b.score - a.score)[0]).phase;
}

export default {
    id: 'queue',
    label: 'Queue-based',
    plan: () => null,
    greenDone,
    next,
};
