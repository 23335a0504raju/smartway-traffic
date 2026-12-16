const VEHICLE_KEYS = ['car', 'bus', 'truck', 'motorcycle', 'bicycle', 'train', 'airplane', 'boat'];

/** Older uploads stored the summary as [counts, max, emergency, path]; newer ones as an object. */
export function normalizeSummary(summary) {
    if (Array.isArray(summary)) {
        const counts = summary[0] && typeof summary[0] === 'object' ? summary[0] : {};
        return { ...counts, emergency: summary[2] === true };
    }
    return summary && typeof summary === 'object' ? summary : {};
}

export function vehicleCounts(summary) {
    const s = normalizeSummary(summary);
    return VEHICLE_KEYS
        .map((key) => [key, Number(s[key]) || 0])
        .filter(([, n]) => n > 0);
}

export const sumCounts = (pairs) => pairs.reduce((total, [, n]) => total + n, 0);

const titleCase = (s) => s.toLowerCase().replace(/(^|[\s_])\w/g, (c) => c.toUpperCase()).replace(/_/g, ' ');

export function incidentLabel(summary) {
    const s = normalizeSummary(summary);
    if (s.accident_type) return titleCase(String(s.accident_type));
    if (Array.isArray(s.alerts) && s.alerts.length) return String(s.alerts[0]);
    if (Number(s.ambulance) > 0) return 'Ambulance';
    if (Number(s.firetruck) > 0 || Number(s['fire truck']) > 0) return 'Fire truck';
    if (Number(s.police) > 0) return 'Police vehicle';
    if (Number(s.ACCIDENT) > 0) return 'Accident';
    return 'Emergency';
}

export function reportOf(log) {
    const d = log?.detailed_analysis;
    return (typeof d === 'string' ? d : d?.ai_report) || null;
}

export const formatDate = (value) =>
    new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDateTime = (value) =>
    new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const locationOf = (video) =>
    [video?.road_name, video?.city].filter(Boolean).join(', ') || 'Unknown location';
