// The emailed link that lets the super admin approve a new person.
import crypto from 'crypto';
import { escapeHtml } from '../../shared/security.js';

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
export async function askForApproval(supabase, sendMail, appUrl, email) {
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
