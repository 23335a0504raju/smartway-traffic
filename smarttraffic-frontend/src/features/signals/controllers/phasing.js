// Which roads get the green together. A "phase" is one group of roads.
export const ROADS = ['north', 'south', 'east', 'west'];

export const PHASINGS = {
    // one road moves at a time, so it can go left, straight or right with nothing crossing it
    single: {
        id: 'single', label: 'One road at a time', turns: true,
        phases: ['north', 'east', 'south', 'west'],
        roads: { north: ['north'], east: ['east'], south: ['south'], west: ['west'] },
        fixedPlan: { north: 20, east: 20, south: 20, west: 20 },
    },
    // opposite roads move together; straight-through only, so their paths never cross
    paired: {
        id: 'paired', label: 'Opposite roads together', turns: false,
        phases: ['NS', 'EW'],
        roads: { NS: ['north', 'south'], EW: ['east', 'west'] },
        fixedPlan: { NS: 30, EW: 30 },
    },
};

export const phaseOf = (phasing, road) => phasing.phases.find((phase) => phasing.roads[phase].includes(road));

export const isClosed = (phasing, phase, blocked) => phasing.roads[phase].every((road) => road === blocked);

/** The phase after `phase` in turn, passing over one whose only road is closed. */
export function phaseAfter(phasing, phase, blocked = null) {
    const { phases } = phasing;
    for (let i = 1; i <= phases.length; i++) {
        const next = phases[(phases.indexOf(phase) + i) % phases.length];
        if (!isClosed(phasing, next, blocked)) return next;
    }
    return phase;
}
