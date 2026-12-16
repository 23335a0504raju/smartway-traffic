// Turns what was measured in a video into traffic for one road of the simulator.
// The result is a scenario to experiment with, not a picture of that road today.

export const MAX_FLOW = 1800; // one lane per road cannot take meaningfully more

// bicycles move like motorcycles as far as this model is concerned
const SIM_TYPE = { car: 'car', motorcycle: 'bike', bicycle: 'bike', bus: 'bus', truck: 'truck' };

/** The directions of a counted video that have something to use. */
export function measurementsOf(video) {
    const traffic = video?.analysis_summary?.traffic;
    if (traffic?.status !== 'done') return [];
    return Object.entries(traffic.directions)
        .filter(([, d]) => d.total > 0)
        .map(([direction, d]) => ({
            direction, seconds: traffic.seconds, total: d.total, classes: d.classes, quality: d.quality,
            perHour: d.estimate.per_hour, low: d.estimate.low, high: d.estimate.high,
        }))
        .sort((a, b) => b.total - a.total);
}

/** Only an accident the video check confirmed; "unavailable" or a motion-rule guess is not one. */
export function confirmedAccident(video) {
    const summary = video?.analysis_summary;
    if (summary?.verification?.status !== 'confirmed') return null;
    return { type: summary.accident_type || 'accident', severity: summary.severity || null };
}

export function mixOf(classes) {
    const counts = {};
    for (const [name, n] of Object.entries(classes)) {
        const type = SIM_TYPE[name];
        if (type && n > 0) counts[type] = (counts[type] || 0) + n;
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return total ? Object.entries(counts).map(([type, n]) => [type, n / total]) : null;
}

export function roadFromMeasurement(video, m) {
    return {
        flow: Math.min(MAX_FLOW, m.perHour),
        mix: mixOf(m.classes),
        source: { videoId: video.id, name: video.filename, ...m, capped: m.perHour > MAX_FLOW },
    };
}

/** Kept in this browser only, separately for each account. */
const storageKey = (account) => `signal-scenario:${account}`;

export function loadScenario(storage, account) {
    try {
        const saved = JSON.parse(storage.getItem(storageKey(account)));
        return { roads: saved?.roads || {}, blocked: saved?.blocked || null };
    } catch {
        return { roads: {}, blocked: null };
    }
}

export function saveScenario(storage, account, scenario) {
    try {
        storage.setItem(storageKey(account), JSON.stringify(scenario));
    } catch {
        // storage full or switched off: the scenario just lasts until the page is closed
    }
}

export const roadFlows = (base, roads) =>
    Object.fromEntries(Object.entries(base).map(([road, flow]) => [road, roads[road]?.flow ?? flow]));

export const roadMixes = (roads) =>
    Object.fromEntries(Object.entries(roads).filter(([, r]) => r.mix).map(([road, r]) => [road, r.mix]));
