/** How full one lane would be at an hourly rate, given the most it can take. */
export function congestionLevel(perHour, capacity) {
    const share = perHour / capacity;
    return share < 0.35 ? 'Light' : share < 0.7 ? 'Moderate' : 'Heavy';
}

/** One entry per video with a confirmed accident, newest first. */
export function accidentRecords(logs) {
    const byVideo = new Map();
    for (const log of logs) {
        const data = log.analysis_data;
        if (data?.verification?.status !== 'confirmed') continue;
        byVideo.set(log.video_id ?? log.created_at, {
            id: log.video_id ?? log.created_at, at: log.created_at,
            type: data.accident_type || 'Accident', severity: data.severity || null,
        });
    }
    return [...byVideo.values()].sort((a, b) => new Date(b.at) - new Date(a.at));
}

/** The busiest direction of each counted video. */
export function countedVideos(videos, capacity) {
    return videos.flatMap((video) => {
        const traffic = video.analysis_summary?.traffic;
        if (traffic?.status !== 'done') return [];
        const busiest = Object.values(traffic.directions).sort((a, b) => b.total - a.total)[0];
        return [{
            id: video.id, name: video.filename, at: video.created_at, seconds: traffic.seconds, total: busiest.total,
            perHour: busiest.estimate.per_hour, quality: busiest.quality, level: congestionLevel(busiest.estimate.per_hour, capacity),
        }];
    });
}
