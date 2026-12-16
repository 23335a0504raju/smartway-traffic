// Queue-based adaptive control: decides from what is on the road right now whether
// the current green is still the better use of the junction. It has no cycle and no
// plan. Changing costs yellow and all-red time, so the other side has to be clearly
// ahead, and nobody is left waiting beyond a limit.
import { MIN_GREEN } from './timing.js';

export const MAX_GREEN = 60; // the longest one side keeps the green while the other waits
export const MAX_WAIT = 90; // the other side is served once somebody has stood this long
const CLEARLY_MORE = 2.5; // the other side's score must beat ours by this factor
const AND_BY = 4; // plus this many vehicles, so small queues do not flip the lights
const LOOK_AHEAD = 5; // seconds of further arrivals counted as demand

function side(seen, axis) {
    // a closed road cannot move, so it is not demand
    const roads = Object.entries(seen.roads).filter(([road, r]) => r.axis === axis && road !== seen.blocked);
    let present = 0;
    let rate = 0;
    let longestWait = 0;
    for (const [, r] of roads) {
        present += r.queue + r.approaching;
        rate += r.arrivalRate;
        longestWait = Math.max(longestWait, r.longestWait);
    }
    return { present, longestWait, score: present + rate * LOOK_AHEAD + longestWait / 10 };
}

function greenDone(seen) {
    const { axis, elapsed } = seen.signal;
    if (elapsed < MIN_GREEN) return false;
    const ours = side(seen, axis);
    const theirs = side(seen, axis === 'NS' ? 'EW' : 'NS');
    if (!theirs.present) return false; // rest in green
    if (!ours.present) return true; // nothing left to serve here
    if (elapsed >= MAX_GREEN || theirs.longestWait >= MAX_WAIT) return true;
    return theirs.score > ours.score * CLEARLY_MORE + AND_BY;
}

export default {
    id: 'queue',
    label: 'Queue-based',
    plan: () => null,
    greenDone,
};
