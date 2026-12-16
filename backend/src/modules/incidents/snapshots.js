import express from 'express';
import path from 'path';
import { snapshotName } from '../../shared/security.js';

/**
 * Snapshot names are long random strings, and a new one is not in the database
 * until it is saved. Once saved, only its owner may use it.
 */
export async function maySeeSnapshot(supabase, user, value) {
    const name = snapshotName(value);
    if (!name) return false;
    const { data, error } = await supabase
        .from('traffic_logs').select('owner_email').like('snapshot_url', `%${name}`);
    if (error) throw error;
    return !data.length || data.some((row) => row.owner_email === user.email);
}

/** Snapshots are private. */
export function snapshotsRouter({ supabase, storage, signedIn }) {
    const router = express.Router();
    router.get('/snapshots/:name', signedIn, async (req, res) => {
        const name = snapshotName(req.params.name);
        if (!name) return res.status(404).json({ error: 'Not found' });

        const allowed = await maySeeSnapshot(supabase, req.user, name).catch(() => false);
        if (!allowed) return res.status(404).json({ error: 'Not found' });

        const local = await storage.localSnapshot(name).catch(() => null);
        if (!local) return res.status(404).json({ error: 'Not found' });
        res.set('Cache-Control', 'private, max-age=300');
        res.sendFile(path.resolve(local), (err) => {
            if (err && !res.headersSent) res.status(404).json({ error: 'Not found' });
        });
    });
    return router;
}
