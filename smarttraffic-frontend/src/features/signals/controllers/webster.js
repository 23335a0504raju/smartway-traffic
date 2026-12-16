// Webster's method: green times worked out from the hourly demand on each road.
import { LOST_PER_PHASE, MIN_GREEN, SATURATION } from './timing.js';

/**
 * `flows` are vehicles per hour on each road. The optimum cycle is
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

// a closed road asks for no green
const plan = (seen) => websterPlan(seen.blocked ? { ...seen.flows, [seen.blocked]: 0 } : seen.flows);

export default {
    id: 'webster',
    label: "Webster's method",
    plan,
    greenDone: (seen) => seen.signal.elapsed >= plan(seen)[seen.signal.axis],
};
