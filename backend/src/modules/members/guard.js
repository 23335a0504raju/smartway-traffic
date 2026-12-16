// Login check and the daily limits on admins.
import { askForApproval } from './approval.js';
import { findMember } from './find.js';
import { DAILY_LIMITS, isSuper } from './roles.js';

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
