// Runs a line count in the background and keeps the result with the video.
import { countTraffic } from '../../shared/engine.js';

export function makeMeasure({ supabase }) {
    // read just before writing, so results saved while counting are kept
    const store = async (videoId, traffic) => {
        const { data, error } = await supabase.from('videos').select('analysis_summary').eq('id', videoId);
        if (error) throw error;
        if (!data.length) return; // the video was deleted meanwhile
        const summary = data[0].analysis_summary;
        const kept = summary && !Array.isArray(summary) ? summary : {};
        const { error: saveError } = await supabase
            .from('videos').update({ analysis_summary: { ...kept, traffic } }).eq('id', videoId);
        if (saveError) throw saveError;
    };

    const run = async (video, line) => {
        try {
            const result = await countTraffic(video.filepath, line);
            await store(video.id, { status: 'done', line, counted_at: new Date().toISOString(), ...result });
        } catch (err) {
            const reason = err.response?.status === 422 ? err.response.data.detail : 'The video could not be counted. Try again.';
            console.error('Count failed:', err.response?.data?.detail || err.message);
            await store(video.id, { status: 'failed', line, error: reason });
        }
    };

    return { store, run };
}
