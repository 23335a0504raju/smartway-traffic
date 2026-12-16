// Mail to the owner of the app (the EMAIL_USER account), for approval requests.
import nodemailer from 'nodemailer';

export function makeOwnerMailer({ EMAIL_USER, EMAIL_PASS }) {
    return async (message) => {
        if (!EMAIL_USER || !EMAIL_PASS) throw new Error('EMAIL_USER and EMAIL_PASS are not set');
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: EMAIL_USER, pass: EMAIL_PASS.replace(/"/g, '') },
            connectionTimeout: 15000,
        });
        await transporter.sendMail({ from: EMAIL_USER, to: EMAIL_USER, ...message });
    };
}
