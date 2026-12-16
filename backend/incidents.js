// Decisions about an analysis result. No database or network calls, so they can be tested.

const VEHICLE_KEYS = ['car', 'bus', 'truck', 'motorcycle', 'bicycle', 'train', 'airplane', 'boat'];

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
