// All outgoing mail. With MAIL_RELAY_URL set, it goes through the Vercel function in
// smarttraffic-frontend/api, because Render's free plan blocks SMTP. Otherwise, as on
// a laptop, it goes straight to Gmail.
import fs from 'fs';
import nodemailer from 'nodemailer';

export function makeMailer({ EMAIL_USER, EMAIL_PASS, MAIL_RELAY_URL, MAIL_RELAY_SECRET }) {
    const relay = Boolean(MAIL_RELAY_URL && MAIL_RELAY_SECRET);

    /** Without `to`, the message goes to the owner of the app (EMAIL_USER). */
    const send = async (message) => {
        if (relay) {
            const attachments = (message.attachments || []).map(({ path, filename, cid }) => ({
                filename, cid, content: fs.readFileSync(path).toString('base64'),
            }));
            const res = await fetch(MAIL_RELAY_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Mail-Secret': MAIL_RELAY_SECRET },
                body: JSON.stringify({ ...message, attachments }),
                signal: AbortSignal.timeout(30000),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(`Mail relay answered ${res.status}: ${body?.error || 'no details'}`);
            }
            return;
        }
        if (!EMAIL_USER || !EMAIL_PASS) throw new Error('EMAIL_USER and EMAIL_PASS are not set');
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: EMAIL_USER, pass: EMAIL_PASS.replace(/"/g, '') },
            connectionTimeout: 15000,
        });
        await transporter.sendMail({ from: EMAIL_USER, to: EMAIL_USER, ...message });
    };

    return { send, configured: relay || Boolean(EMAIL_USER && EMAIL_PASS) };
}
