const VEHICLE_KEYS = ['car', 'bus', 'truck', 'motorcycle', 'bicycle'];

/** Older uploads stored the summary as [counts, max, emergency, path]; newer ones as an object. */
export function normalizeSummary(summary) {
    if (Array.isArray(summary)) {
        const counts = summary[0] && typeof summary[0] === 'object' ? summary[0] : {};
        return { ...counts, emergency: summary[2] === true };
    }
    return summary && typeof summary === 'object' ? summary : {};
}

export function hasIncident(summary) {
    const s = normalizeSummary(summary);
    return s.emergency === true || Boolean(s.accident_type) || Number(s.ACCIDENT) > 0;
}

/** True when nobody could check the video, so neither "accident" nor "normal" is known. */
export const needsReview = (summary) => normalizeSummary(summary).verification?.status === 'unavailable';

/** An analysis still "processing" after this long was interrupted, e.g. by a server restart. */
const STALL_MS = 15 * 60 * 1000;

export const isAnalyzing = (video) =>
    video.status === 'processing' && Date.now() - new Date(video.created_at) < STALL_MS;

/** A line count still running; an older one was interrupted, e.g. by a server restart. */
export function isCounting(video) {
    const traffic = normalizeSummary(video.analysis_summary).traffic;
    return traffic?.status === 'counting' && Date.now() - new Date(traffic.started_at) < 30 * 60 * 1000;
}

export const isPhoto = (video) => /\.(jpe?g|png|webp|bmp)$/i.test(video.filename || '');

export function statusBadge(video) {
    if (isAnalyzing(video)) return { tone: 'warning', label: 'Analyzing' };
    if (video.status === 'processing') return { tone: 'warning', label: 'Interrupted' };
    if (video.status !== 'processed') return { tone: 'warning', label: String(video.status).replace(/_/g, ' ') };
    if (needsReview(video.analysis_summary)) return { tone: 'warning', label: 'Needs review' };
    return hasIncident(video.analysis_summary) ? { tone: 'danger', label: 'Incident' } : { tone: 'success', label: 'Analyzed' };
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
