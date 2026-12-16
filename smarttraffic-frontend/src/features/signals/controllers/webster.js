// Webster's method: green times worked out from the hourly demand on each road.
import { PHASINGS, isClosed, phaseAfter } from './phasing.js';
import { LOST_PER_PHASE, MIN_GREEN, SATURATION } from './timing.js';

/**
 * `flows` are vehicles per hour on each road. The optimum cycle is
 * C = (1.5L + 5) / (1 - Y), and green time is shared by each phase's busiest road.
 * A phase whose road is closed (`blocked`) gets no share.
 */
export function websterPlan(flows, phasing = PHASINGS.paired, blocked = null) {
    const open = phasing.phases.filter((phase) => !isClosed(phasing, phase, blocked));
    const y = Object.fromEntries(phasing.phases.map((phase) => [
        phase,
        Math.max(0, ...phasing.roads[phase].filter((road) => road !== blocked).map((road) => flows[road])) / SATURATION[phasing.id],
    ]));
    const Y = open.reduce((total, phase) => total + y[phase], 0);
    const lost = open.length * LOST_PER_PHASE;
    const longest = phasing.phases.length > 2 ? 150 : 120;
    const cycle = Y >= 0.93 ? longest : Math.min(longest, Math.max(30, (1.5 * lost + 5) / (1 - Y)));
    const green = Object.fromEntries(phasing.phases.map((phase) => [
        phase,
        Math.max(MIN_GREEN, Math.round((cycle - lost) * (Y ? y[phase] / Y : 1 / open.length))),
    ]));
    return { ...green, cycle: Math.round(cycle), ratio: Y, overloaded: Y >= 0.93 };
}

const plan = (seen) => websterPlan(seen.flows, seen.phasing, seen.blocked);

export default {
    id: 'webster',
    label: "Webster's method",
    plan,
    greenDone: (seen) => seen.signal.elapsed >= plan(seen)[seen.signal.phase],
    next: (seen) => phaseAfter(seen.phasing, seen.signal.phase, seen.blocked),
};
