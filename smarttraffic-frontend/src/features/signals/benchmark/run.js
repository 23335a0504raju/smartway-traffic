// Compares the controllers on the same traffic, over several random seeds.
// No drawing and no browser APIs: the page's worker and the command line both use it.
import { CONTROLLERS, addAccident, addAmbulance, advance, changeDemand, createSim, stats } from '../sim/signalSim.js';

export const DURATION = 900; // simulated seconds per run
export const DEFAULT_SEEDS = 10;
// with one road at a time the junction carries much less, so it gets this share of the traffic
export const DEMAND_SCALE = { paired: 1, single: 0.6 };

const flows = (north, south, east, west) => ({ north, south, east, west });

export const SCENARIOS = [
    { id: 'low', label: 'Low traffic', flows: flows(150, 150, 150, 150) },
    { id: 'normal', label: 'Normal traffic', flows: flows(400, 350, 300, 250) },
    { id: 'heavy', label: 'Heavy traffic', flows: flows(700, 700, 650, 650) },
    { id: 'unequal', label: 'Unequal roads', flows: flows(900, 700, 120, 80) },
    {
        id: 'surge', label: 'Sudden surge (north, 5 to 10 min)', flows: flows(350, 350, 300, 300),
        events: [{ at: 300, type: 'demand', road: 'north', flow: 1100 }, { at: 600, type: 'demand', road: 'north', flow: 350 }],
    },
    {
        id: 'accident', label: 'Accident (north closed for 3 min)', flows: flows(500, 450, 350, 300),
        events: [{ at: 200, type: 'accident', road: 'north', seconds: 180 }],
    },
    {
        id: 'ambulance', label: 'Four ambulances', flows: flows(450, 400, 350, 300),
        events: [['east', 100], ['north', 300], ['west', 500], ['south', 700]].map(([road, at]) => ({ at, type: 'ambulance', road })),
    },
];

export const METRICS = [
    { id: 'wait', label: 'Average wait', unit: 's', lowerIsBetter: true },
    { id: 'travel', label: 'Average travel time', unit: 's', lowerIsBetter: true },
    { id: 'maxQueue', label: 'Longest queue', unit: 'vehicles', lowerIsBetter: true },
    { id: 'stops', label: 'Stops per vehicle', unit: '', lowerIsBetter: true },
    { id: 'passed', label: 'Vehicles through', unit: '', lowerIsBetter: false },
    { id: 'throughput', label: 'Throughput', unit: 'per hour', lowerIsBetter: false },
    { id: 'emergencyWait', label: 'Ambulance delay', unit: 's', lowerIsBetter: true },
];

function apply(sim, event) {
    if (event.type === 'demand') changeDemand(sim, event.road, event.flow);
    else if (event.type === 'accident') addAccident(sim, event.road, event.seconds);
    else addAmbulance(sim, event.road);
}

export function runScenario(scenario, controller, seed, duration = DURATION, phasing = 'paired') {
    const scale = DEMAND_SCALE[phasing];
    const flows = Object.fromEntries(Object.entries(scenario.flows).map(([road, flow]) => [road, Math.round(flow * scale)]));
    const sim = createSim({ flows, controller, phasing, seed });
    for (let t = 0; t < duration; t++) {
        for (const event of scenario.events || []) {
            if (event.at === t) apply(sim, event.flow === undefined ? event : { ...event, flow: Math.round(event.flow * scale) });
        }
        advance(sim, 1);
    }
    return stats(sim);
}

export function meanAndSpread(values) {
    if (!values.length) return null;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const sd = values.length > 1 ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1)) : 0;
    return { mean, sd };
}

/**
 * Every controller sees the same arrivals for a given seed, so `change` compares like
 * with like: the difference of the means from fixed time, in percent.
 */
export function benchmark({ scenarios = SCENARIOS, seeds = DEFAULT_SEEDS, duration = DURATION, phasing = 'single', onProgress } = {}) {
    const ids = Object.keys(CONTROLLERS);
    let done = 0;
    return scenarios.map((scenario) => {
        const runs = Object.fromEntries(ids.map((id) => [id, []]));
        for (let seed = 1; seed <= seeds; seed++) {
            for (const id of ids) {
                runs[id].push(runScenario(scenario, id, seed, duration, phasing));
                onProgress?.(++done / (scenarios.length * seeds * ids.length));
            }
        }
        const results = Object.fromEntries(ids.map((id) => [id, Object.fromEntries(METRICS.map(({ id: metric }) => [
            metric, meanAndSpread(runs[id].map((r) => r[metric]).filter((v) => v !== null)),
        ]))]));
        for (const id of ids) {
            for (const { id: metric } of METRICS) {
                const value = results[id][metric];
                const base = results.fixed[metric];
                if (value) value.change = base?.mean ? (100 * (value.mean - base.mean)) / base.mean : null;
            }
        }
        return { id: scenario.id, label: scenario.label, results };
    });
}
