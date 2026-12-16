// Who may use the app, what each person owns, and the limits on admins.
import crypto from 'crypto';
import express from 'express';
import { escapeHtml, snapshotName } from './security.js';

/** Per 24 hours, for admins. The super admin has no limit. */
export const DAILY_LIMITS = { upload: 5, report: 10, sumo: 5 };

export const isSuper = (user) => user?.role === 'super_admin';

/** Admins can only email themselves, so the app cannot be used to mail strangers. */
export const alertRecipient = (user, typed, fallback) => (isSuper(user) ? typed || fallback : user.email);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const APPROVAL_DAYS = 7;

/** Signature that lets whoever holds the approval email decide about one address. */
function approvalSignature(email, exp) {
    return crypto.createHmac('sha256', process.env.AI_SHARED_SECRET).update(`approve|${email}|${exp}`).digest('hex');
}

export function approvalLink(baseUrl, email, now = Date.now()) {
    const exp = Math.floor(now / 1000) + APPROVAL_DAYS * 24 * 60 * 60;
    return `${baseUrl}/approve?${new URLSearchParams({ email, exp, sig: approvalSignature(email, exp) })}`;
}

export function validApproval({ email, exp, sig } = {}) {
    if (typeof email !== 'string' || typeof sig !== 'string' || !(Number(exp) > Date.now() / 1000)) return false;
    const expected = Buffer.from(approvalSignature(email, Number(exp)));
    const given = Buffer.from(sig);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** Emails the super admin once per waiting person. A failed send is retried on their next visit. */
async function askForApproval(supabase, sendMail, appUrl, email) {
    // Claim the send first: the first page load makes several requests at once.
    const { data, error } = await supabase
        .from('app_members')
        .update({ notified_at: new Date().toISOString() })
        .eq('email', email).eq('status', 'pending').is('notified_at', null)
        .select('email');
    if (error) throw error;
    if (!data.length) return;

    const link = approvalLink(appUrl, email);
    // not awaited: the waiting person should not have to wait for the mail server
    sendMail({
        subject: `SmartWay Traffic: ${email} wants access`,
        text: `${email} signed in and is waiting for your approval.\n\nApprove or reject (link works for ${APPROVAL_DAYS} days):\n${link}`,
        html: `<p><strong>${escapeHtml(email)}</strong> signed in and is waiting for your approval.</p>`
            + `<p><a href="${escapeHtml(link)}">Approve or reject</a></p>`
            + `<p>The link works for ${APPROVAL_DAYS} days. If you don't know this person, ignore this email or reject.</p>`,
    }).catch(async (err) => {
        console.error('Approval email failed:', err.message);
        await supabase.from('app_members').update({ notified_at: null }).eq('email', email);
    });
}

async function findMember(supabase, email) {
    const { data, error } = await supabase.from('app_members').select('role, status').eq('email', email);
    if (error) throw error;
    return data?.[0];
}

/**
 * Middleware factory: the caller must send a valid Supabase access token for a
 * confirmed email, and be an approved member with one of the given roles. A new
 * person is put on the list as waiting, and the super admin is emailed.
 */
export function makeRequireRole(supabase, { sendMail, appUrl }) {
    return (...roles) => async (req, res, next) => {
        const token = req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
        if (!token) return res.status(401).json({ error: 'Login required' });

        try {
            const { data, error } = await supabase.auth.getUser(token);
            const user = data?.user;
            if (error || !user) return res.status(401).json({ error: 'Invalid or expired session' });
            if (!user.email || !user.email_confirmed_at) {
                return res.status(403).json({ error: 'A verified email address is required' });
            }

            const email = user.email.toLowerCase();
            let member = await findMember(supabase, email);
            if (!member) {
                // Ignore duplicates: the first page load sends several requests at once.
                const { error: joinError } = await supabase
                    .from('app_members')
                    .upsert({ email, role: 'admin' }, { onConflict: 'email', ignoreDuplicates: true });
                if (joinError) throw joinError;
                member = await findMember(supabase, email);
            }

            if (member.status === 'pending') {
                await askForApproval(supabase, sendMail, appUrl, email);
                return res.status(403).json({
                    status: 'pending',
                    error: 'The owner has been asked to approve your account.',
                });
            }
            if (member.status !== 'approved') {
                return res.status(403).json({ error: 'Your access has been turned off.' });
            }
            if (!roles.includes(member.role)) {
                return res.status(403).json({ error: 'You do not have access to this action' });
            }

            req.user = { email, role: member.role };
            next();
        } catch (err) {
            console.error('Auth check failed:', err.message);
            res.status(503).json({ error: 'Could not verify access, try again' });
        }
    };
}

export const makeDailyLimit = (supabase) => (kind) => async (req, res, next) => {
    if (isSuper(req.user)) return next();
    try {
        const { email } = req.user;
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        // Record first, then count, so requests sent together cannot all slip through.
        const { error: insertError } = await supabase.from('usage_events').insert([{ email, kind }]);
        if (insertError) throw insertError;
        const { data, error } = await supabase
            .from('usage_events').select('id').eq('email', email).eq('kind', kind).gte('created_at', since);
        if (error) throw error;
        if (data.length > DAILY_LIMITS[kind]) {
            return res.status(429).json({ error: `Daily limit reached (${DAILY_LIMITS[kind]}). Try again tomorrow.` });
        }
        next();
    } catch (err) {
        console.error('Limit check failed:', err.message);
        res.status(503).json({ error: 'Could not check your daily limit, try again' });
    }
};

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
