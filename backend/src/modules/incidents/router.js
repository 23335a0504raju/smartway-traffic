import express from 'express';

export function emergenciesRouter({ supabase, signedIn }) {
    const router = express.Router();
    router.get('/emergencies', signedIn, async (req, res) => {
        try {
            // Fetch logs where emergency_detected is true, join with videos for location
            const { data, error } = await supabase
                .from('traffic_logs')
                .select('*, videos(*)')
                .eq('owner_email', req.user.email)
                .eq('emergency_detected', true)
                .order('created_at', { ascending: false });

            if (error) throw error;
            res.json(data);
        } catch (error) {
            console.error("List Emergencies Error:", error);
            res.status(500).json({ error: 'Failed to fetch emergencies' });
        }
    });
    return router;
}
