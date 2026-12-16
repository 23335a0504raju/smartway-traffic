import express from 'express';
import { validApproval } from './approval.js';
import { findMember } from './find.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** User management, for the super admin only. */
export function membersRouter(supabase, requireRole) {
    const router = express.Router();
    const superOnly = requireRole('super_admin');
    const run = (handler) => async (req, res) => {
        try {
            await handler(req, res);
        } catch (err) {
            console.error('Members Error:', err.message);
            res.status(500).json({ error: 'Could not complete that, try again' });
        }
    };

    // No login: the signed link from the email is the proof. Only a waiting person can be decided.
    router.post('/approvals', run(async (req, res) => {
        const { email, decision } = req.body ?? {};
        if (!validApproval(req.body)) return res.status(403).json({ error: 'This link is not valid or has expired' });
        if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Unknown decision' });
        const status = decision === 'approve' ? 'approved' : 'blocked';
        const { data, error } = await supabase
            .from('app_members').update({ status })
            .eq('email', email).eq('status', 'pending').eq('role', 'admin')
            .select('email');
        if (error) throw error;
        if (!data.length) return res.status(409).json({ error: 'This request was already answered' });
        res.json({ email, status });
    }));

    router.get('/members', superOnly, run(async (req, res) => {
        const { data, error } = await supabase
            .from('app_members').select('email, role, status, created_at').order('created_at', { ascending: false });
        if (error) throw error;
        res.json({ members: data });
    }));

    router.post('/members', superOnly, run(async (req, res) => {
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        if (!EMAIL.test(email)) return res.status(400).json({ error: 'Enter a valid email address' });
        if (await findMember(supabase, email)) return res.status(409).json({ error: 'That person is already on the list' });
        const { error } = await supabase.from('app_members').insert([{ email, role: 'admin', status: 'approved' }]);
        if (error) throw error;
        res.status(201).json({ email });
    }));

    router.patch('/members/:email', superOnly, run(async (req, res) => {
        const status = req.body?.status;
        if (!['approved', 'blocked'].includes(status)) return res.status(400).json({ error: 'status must be approved or blocked' });
        const { data, error } = await supabase
            .from('app_members')
            .update({ status })
            .eq('email', req.params.email.toLowerCase())
            .eq('role', 'admin') // the super admin cannot be blocked
            .select('email');
        if (error) throw error;
        if (!data.length) return res.status(404).json({ error: 'No such admin' });
        res.json({ email: data[0].email, status });
    }));

    return router;
}
