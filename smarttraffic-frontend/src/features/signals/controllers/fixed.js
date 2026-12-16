// Fixed time: every green lasts as long as the plan says, whatever the traffic does.
import { phaseAfter } from './phasing.js';

export default {
    id: 'fixed',
    label: 'Fixed time',
    plan: (seen) => seen.fixedPlan,
    greenDone: (seen) => seen.signal.elapsed >= seen.fixedPlan[seen.signal.phase],
    next: (seen) => phaseAfter(seen.phasing, seen.signal.phase),
};
