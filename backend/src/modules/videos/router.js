// Uploading, listing, deleting and watching a video.
import express from 'express';
import fs from 'fs';
import path from 'path';
import { alertRecipient } from '../members/index.js';
import { expensiveLimit } from '../../shared/security.js';
import { createStreamTicket } from '../../shared/engine.js';
import { mediaUpload } from './upload.js';

export function libraryRouter({ supabase, storage, signedIn, dailyLimit, analyzeUpload }) {
    const router = express.Router();
    // Short-lived permission to open the live detection stream for one video.
    router.post('/videos/:id/stream-ticket', signedIn, async (req, res) => {
        const { data: video, error } = await supabase
            .from('videos')
            .select('filepath')
            .eq('id', req.params.id)
            .eq('owner_email', req.user.email)
            .single();
        if (error || !video) return res.status(404).json({ error: 'Video not found' });
        res.json(createStreamTicket(video.filepath));
    });

    // 2. Upload Video -> Store it -> Save DB Record -> Analyze in the background
    router.post('/videos', expensiveLimit, signedIn, dailyLimit('upload'), mediaUpload.single('video'), async (req, res) => {
        try {
            if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

            const { originalname, filename, path: filepath, size } = req.file;
            const { address_line, city, state, country, pincode, road_name } = req.body;
            const email = alertRecipient(req.user, req.body.email);

            // A. Store the file where the AI engine can reach it, then create the DB record
            await storage.saveVideo(filename, filepath, req.file.mimetype);

            const { data: videoRecord, error: insertError } = await supabase
                .from('videos')
                .insert([
                    {
                        filename: originalname, // Display name
                        filepath: filename,     // Stored filename in uploads/ folder
                        size_bytes: size,
                        status: 'processing',
                        owner_email: req.user.email,
                        // Address Details
                        address_line, city, state, country, pincode, road_name, email
                    }
                ])
                .select()
                .single();

            if (insertError) {
                await storage.removeVideo(filename).catch((err) => console.error('Cleanup failed:', err.message));
                throw insertError;
            }

            // B. Analyze in the background. The page polls until the status changes.
            res.status(202).json({ message: 'Video uploaded. Analysis is running.', video: videoRecord });
            analyzeUpload(videoRecord.id, filename, req.user.email).catch((err) => console.error('Analysis error:', err.message));

        } catch (error) {
            console.error('Upload Error:', error);
            res.status(500).json({ error: 'Failed to upload video' });
        } finally {
            // the local copy was only needed to get the file into storage
            if (req.file) fs.rmSync(req.file.path, { force: true });
        }
    });

    // 3. List Videos
    router.get('/videos', signedIn, async (req, res) => {
        try {
            const { data, error } = await supabase
                .from('videos').select('*').eq('owner_email', req.user.email)
                .order('created_at', { ascending: false });

            if (error) throw error;
            res.json(data);
        } catch (error) {
            console.error("List Videos Error:", error);
            res.status(500).json({ error: 'Failed to fetch videos' });
        }
    });

    // 4. Delete Video
    router.delete('/videos/:id', signedIn, async (req, res) => {
        try {
            const { id } = req.params;

            // Get file path from DB
            const { data: video, error: fetchError } = await supabase
                .from('videos')
                .select('filepath')
                .eq('id', id)
                .eq('owner_email', req.user.email)
                .single();

            if (fetchError) return res.status(404).json({ error: 'Video not found' });

            // Delete from DB
            const { error: deleteError } = await supabase
                .from('videos')
                .delete()
                .eq('id', id);

            if (deleteError) throw deleteError;

            // Delete the file itself. Snapshots stay: saved reports still show them.
            await storage.removeVideo(video.filepath).catch((err) => console.error('Storage delete failed:', err.message));
            fs.rmSync(path.join('uploads', path.basename(video.filepath)), { force: true });

            res.json({ message: 'Video deleted' });
        } catch (error) {
            console.error('Delete Error:', error);
            res.status(500).json({ error: 'Failed to delete video' });
        }
    });

    return router;
}
