// Checking a video again, and saving the results of a live detection run.
import express from 'express';
import { applyVerdict, isDecided, maySeeSnapshot, mergeSummary, needsAlert, saveTrafficLog, trafficLogRow } from '../incidents/index.js';
import { expensiveLimit, snapshotName } from '../../shared/security.js';

export function resultsRouter({ supabase, storage, signedIn, dailyLimit, judgeVideo, writeReport, sendAlert }) {
    const router = express.Router();
    // Ask again when the vision model could not be reached.
    router.post('/videos/:id/verify', expensiveLimit, signedIn, dailyLimit('report'), async (req, res) => {
        try {
            const { data: video, error: findError } = await supabase
                .from('videos').select('id, filepath, analysis_summary').eq('id', req.params.id).eq('owner_email', req.user.email).single();
            if (findError || !video) return res.status(404).json({ error: 'Video not found' });

            const judged = await judgeVideo(video.filepath);
            const { snapshot } = judged;
            // a fresh analysis must not throw away the line-crossing count
            const traffic = video.analysis_summary?.traffic;
            const summary = { ...judged.summary, ...(traffic && { traffic }) };
            const { error } = await supabase
                .from('videos').update({ status: 'processed', analysis_summary: summary }).eq('id', video.id);
            if (error) throw error;
            const row = trafficLogRow(video.id, summary, { snapshotPath: snapshot && `uploads/${snapshot}` });
            await saveTrafficLog(supabase, { ...row, owner_email: req.user.email });
            res.json({ verification: summary.verification });
        } catch (err) {
            console.error('Verify Error:', err.response?.data?.detail || err.message);
            res.status(502).json({ error: 'Could not check this video, try again in a moment' });
        }
    });

    // 5. Update Analysis (For saving results from Simulation Page)
    router.put('/videos/:id/analysis', expensiveLimit, signedIn, dailyLimit('report'), async (req, res) => {
        try {
            const { id } = req.params;
            // MUST use 'let' because we update analysis_summary with AI results
            let { analysis_summary } = req.body;
            if (!analysis_summary || typeof analysis_summary !== 'object' || Array.isArray(analysis_summary)) {
                return res.status(400).json({ error: 'analysis_summary must be an object' });
            }

            // Check ownership before spending anything on Gemini or alerts
            const { data: owned } = await supabase
                .from('videos').select('id, filepath, analysis_summary').eq('id', id).eq('owner_email', req.user.email);
            if (!owned?.length) return res.status(404).json({ error: 'Video not found' });

            // Never use a client-supplied path. Only accept the name of a snapshot we
            // generated, and always resolve it inside uploads/.
            let snapshot_path = null;
            if (req.body.snapshot_path) {
                const name = snapshotName(req.body.snapshot_path);
                if (!name || !await maySeeSnapshot(supabase, req.user, name)) {
                    return res.status(400).json({ error: 'Invalid snapshot reference' });
                }
                snapshot_path = `uploads/${name}`;
                // Gemini and the email need the picture on this server's disk
                await storage.localSnapshot(name);
            }

            // Whether there was an accident is decided here, never by the browser.
            let verdict = owned[0].analysis_summary?.verification;
            if (!isDecided(verdict)) {
                verdict = await judgeVideo(owned[0].filepath)
                    .then((judged) => judged.summary.verification)
                    .catch((err) => {
                        console.error('Verification failed:', err.message);
                        return { status: 'unavailable', reason: 'The video could not be checked.' };
                    });
            }
            analysis_summary = applyVerdict(mergeSummary(owned[0].analysis_summary, analysis_summary), verdict);
            if (verdict.snapshot) {
                snapshot_path = `uploads/${verdict.snapshot}`;
                await storage.localSnapshot(verdict.snapshot);
            }

            const { aiReport, smsSummary } = await writeReport(analysis_summary, snapshot_path, verdict);

            // 1. Update Video Record
            const { data: video, error } = await supabase
                .from('videos')
                .update({
                    status: 'processed',
                    analysis_summary
                })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            // 2. Record it for the dashboard and reports
            const hasEmergency = needsAlert(analysis_summary);
            try {
                const row = trafficLogRow(id, analysis_summary, { snapshotPath: snapshot_path, aiReport });
                await saveTrafficLog(supabase, { ...row, owner_email: req.user.email });
            } catch (logError) {
                // Still alert: a database problem must not silence an accident.
                console.error('Failed to save traffic log:', logError.message);
            }

            const alertStatus = await sendAlert({
                videoId: id, user: req.user, hasEmergency, verdict, snapshot_path, smsSummary,
            });

            res.json({ message: 'Analysis updated and logged', video, ai_report: aiReport, alert_status: alertStatus });
        } catch (error) {
            console.error('Update Analysis Error:', error);
            res.status(500).json({ error: 'Failed to update analysis' });
        }
    });

    return router;
}
