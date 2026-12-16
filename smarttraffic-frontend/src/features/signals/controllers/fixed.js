// Fixed time: every green lasts as long as the plan says, whatever the traffic does.
export default {
    id: 'fixed',
    label: 'Fixed time',
    plan: (seen) => seen.fixedPlan,
    greenDone: (seen) => seen.signal.elapsed >= seen.fixedPlan[seen.signal.axis],
};
