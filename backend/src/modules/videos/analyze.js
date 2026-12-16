import crypto from 'crypto';
import { applyVerdict, saveTrafficLog, trafficLogRow } from '../incidents/index.js';
import { snapshotName } from '../../shared/security.js';
import { processVideo } from '../../shared/engine.js';

export function makeAnalysis({ supabase, storage, verifyAccident }) {
    /** Looks at a stored video: the AI engine picks frames, the vision model judges them. */
    async function judgeVideo(filename) {
        const result = await processVideo(filename);
        if (result.status !== 'success') throw new Error('AI engine returned no result');

        const { snapshot, frames = [], ...summary } = result.summary;
        const { frame, ...verdict } = await verifyAccident(frames);
        // keep the frame that shows the accident, for the report and the email
        if (verdict.status === 'confirmed') {
            const name = `snapshot_${crypto.randomBytes(16).toString('hex')}.jpg`;
            await storage.saveSnapshot(name, Buffer.from(frames[frame] ?? frames[0], 'base64'))
                .then(() => { verdict.snapshot = name; })
                .catch((err) => console.error('Snapshot save failed:', err.message));
        }
        return { summary: applyVerdict(summary, verdict), snapshot: verdict.snapshot || snapshotName(snapshot) };
    }

    // Runs after the upload has been answered, so long videos cannot time out the request.
    // An incident found here is recorded but nobody is alerted until a person saves it.
    async function analyzeUpload(videoId, filename, owner) {
        // Only touch a video that is still waiting: a person may have saved results meanwhile.
        const finish = (changes) => supabase
            .from('videos').update(changes).eq('id', videoId).eq('status', 'processing').select('id');
        try {
            const { summary, snapshot: name } = await judgeVideo(filename);
            const { data: updated, error } = await finish({ status: 'processed', analysis_summary: summary });
            if (error) throw error;

            // every analysed video is recorded, so calm footage shows in the analytics too
            if (updated.length) {
                const row = trafficLogRow(videoId, summary, { snapshotPath: name && `uploads/${name}` });
                await saveTrafficLog(supabase, { ...row, owner_email: owner });
            }
        } catch (err) {
            console.error('AI Processing Failed:', err.response?.data?.detail || err.message);
            await finish({ status: 'analysis_failed' });
        }
    }

    return { judgeVideo, analyzeUpload };
}
