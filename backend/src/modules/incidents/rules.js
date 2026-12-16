// Decisions about an analysis result. No database or network calls, so they can be tested.

const VEHICLE_KEYS = ['car', 'bus', 'truck', 'motorcycle', 'bicycle'];

export const totalVehicles = (summary) =>
    VEHICLE_KEYS.reduce((total, key) => total + (Number(summary?.[key]) || 0), 0);

/**
 * Accidents, fires and rollovers raise an alert. Police cars, ambulances and
 * fire trucks are shown on screen but do not.
 */
export function needsAlert(summary) {
    const type = String(summary?.accident_type ?? '').trim();
    const alerts = Array.isArray(summary?.alerts) ? summary.alerts : [];
    return summary?.emergency === true
        || (type !== '' && !/^(none|null|false)$/i.test(type))
        || Number(summary?.ACCIDENT) > 0
        || alerts.some((a) => /accident|fire(?!\s*(truck|engine))|rollover|overturn|collision/i.test(a) && !/\bno\b/i.test(a));
}

/**
 * The vision model's verdict replaces whatever the motion rules (or the browser) said
 * about an accident. Without a verdict nothing is claimed: the video needs review.
 */
export function applyVerdict(summary, verdict) {
    const { accident_type, ACCIDENT, alerts, severity, emergency, verification, ...rest } = summary || {};
    const confirmed = verdict.status === 'confirmed';
    return {
        ...rest,
        emergency: confirmed,
        accident_type: confirmed ? verdict.type : null,
        ...(confirmed && verdict.severity && { severity: verdict.severity }),
        ...(confirmed && { ACCIDENT: 1 }),
        verification: verdict,
    };
}

/**
 * What to keep when a live run is saved over an earlier analysis. The new vehicle
 * counts replace the old ones; other measurements stay. The busiest-frame figure
 * from the upload wins, because that pass covered the whole video.
 */
export function mergeSummary(stored, sent) {
    const earlier = stored && typeof stored === 'object' && !Array.isArray(stored) ? { ...stored } : {};
    if (VEHICLE_KEYS.some((key) => key in sent)) VEHICLE_KEYS.forEach((key) => delete earlier[key]);
    const peak = earlier.max_vehicles ?? sent.max_vehicles;
    // line-crossing counts are measured on the server and never taken from the browser
    const { traffic, ...live } = sent;
    return { ...earlier, ...live, ...(peak != null && { max_vehicles: peak }) };
}

/** A verdict worth keeping; anything else is asked again. */
export const isDecided = (verdict) => verdict?.status === 'confirmed' || verdict?.status === 'clear';

/** `results` holds one true/false per channel that was actually tried. */
export function deliveryStatus(results) {
    if (!results.length) return 'skipped';
    if (results.every(Boolean)) return 'sent';
    return results.some(Boolean) ? 'partial' : 'failed';
}

/** A video is alerted once. A failed or skipped attempt may be retried. */
export const alreadyAlerted = (rows) =>
    (rows || []).some((r) => r.delivery_status === 'sent' || r.delivery_status === 'partial');

export function trafficLogRow(videoId, summary, { snapshotPath = null, aiReport = null } = {}) {
    const emergency = needsAlert(summary);
    return {
        video_id: videoId,
        vehicle_count: totalVehicles(summary),
        emergency_detected: emergency,
        analysis_data: summary,
        detailed_analysis: aiReport ? { ai_report: aiReport } : null,
        snapshot_url: snapshotPath,
        signal_status: emergency ? 'red' : 'green',
    };
}
