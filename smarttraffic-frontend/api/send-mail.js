/* global process, Buffer */
// Sends mail for the backend. Render's free plan blocks the SMTP ports, so the backend
// calls this Vercel function, which talks to Gmail. Only the backend knows the secret.
import crypto from 'crypto';
import nodemailer from 'nodemailer';

const digest = (value) => crypto.createHash('sha256').update(String(value ?? '')).digest();

export default async function handler(req, res) {
    const { MAIL_RELAY_SECRET: secret, EMAIL_USER, EMAIL_PASS } = process.env;
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    if (!secret || secret.length < 32 || !EMAIL_USER || !EMAIL_PASS) {
        return res.status(503).json({ error: 'Mail is not set up: MAIL_RELAY_SECRET, EMAIL_USER, EMAIL_PASS' });
    }
    if (!crypto.timingSafeEqual(digest(req.headers['x-mail-secret']), digest(secret))) {
        return res.status(401).json({ error: 'Wrong secret' });
    }

    const { to, subject, text, html, attachments = [] } = req.body ?? {};
    try {
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: EMAIL_USER, pass: EMAIL_PASS.replace(/"/g, '') },
            connectionTimeout: 15000,
        });
        await transporter.sendMail({
            from: EMAIL_USER,
            to: to || EMAIL_USER,
            subject,
            text,
            html,
            // content only: a path or URL here would make this server read it
            attachments: attachments.map(({ filename, cid, content }) => ({
                filename, cid, content: Buffer.from(String(content), 'base64'),
            })),
        });
        res.status(200).json({ sent: true });
    } catch (err) {
        console.error('Send failed:', err.message);
        res.status(502).json({ error: err.message });
    }
}
