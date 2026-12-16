// The counting line: fetch a picture to draw it on, then count the vehicles crossing it.
import express from 'express';
import { firstFrame } from '../../shared/engine.js';
import { expensiveLimit } from '../../shared/security.js';
import { makeMeasure } from './measure.js';

const RUNNING_FOR = 30 * 60 * 1000;
const recent = (time) => Date.now() - new Date(time) < RUNNING_FOR;

export function validLine(line) {
    return Array.isArray(line) && line.length === 4
        && line.every((n) => typeof n === 'number' && n >= 0 && n <= 1)
        && (line[2] - line[0]) ** 2 + (line[3] - line[1]) ** 2 >= 0.01;
}

export function trafficRouter({ supabase, signedIn, dailyLimit }) {
    const router = express.Router();
    const { store, run } = makeMeasure({ supabase });

    const ownVideo = async (req) => {
        const { data, error } = await supabase
            .from('videos').select('id, filepath, status, created_at, analysis_summary')
            .eq('id', req.params.id).eq('owner_email', req.user.email);
        if (error) throw error;
        return data[0];
    };

    router.get('/videos/:id/frame', signedIn, async (req, res) => {
        try {
            const video = await ownVideo(req);
            if (!video) return res.status(404).json({ error: 'Video not found' });
            res.json(await firstFrame(video.filepath));
        } catch (err) {
            console.error('Frame Error:', err.response?.data?.detail || err.message);
            const readable = err.response?.status === 422;
            res.status(readable ? 422 : 502).json({ error: readable ? err.response.data.detail : 'Could not read the video, try again' });
        }
    });

    router.post('/videos/:id/count', expensiveLimit, signedIn, dailyLimit('count'), async (req, res) => {
        try {
            const { line } = req.body ?? {};
            if (!validLine(line)) return res.status(400).json({ error: 'Draw a counting line across the road' });
            const video = await ownVideo(req);
            if (!video) return res.status(404).json({ error: 'Video not found' });
            // the upload analysis would overwrite the count when it finishes
            if (video.status === 'processing' && recent(video.created_at)) {
                return res.status(409).json({ error: 'Wait for the upload analysis to finish' });
            }
            const current = video.analysis_summary?.traffic;
            if (current?.status === 'counting' && recent(current.started_at)) {
                return res.status(409).json({ error: 'This video is already being counted' });
            }
            await store(video.id, { status: 'counting', line, started_at: new Date().toISOString() });
            res.status(202).json({ message: 'Counting started' });
            run(video, line).catch((err) => console.error('Count error:', err.message));
        } catch (err) {
            console.error('Count Error:', err.message);
            res.status(500).json({ error: 'Could not start the count' });
        }
    });

    return router;
}
