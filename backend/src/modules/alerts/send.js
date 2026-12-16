// Email and WhatsApp for a confirmed incident, sent once per video.
import fs from 'fs';
import twilio from 'twilio';
import { alreadyAlerted, deliveryStatus } from '../incidents/index.js';
import { alertRecipient, isSuper } from '../members/index.js';
import { accidentEmail } from './email.js';

/** WhatsApp needs both numbers. Without a destination nothing is sent. */
export function whatsappRoute(env) {
    const address = (value) => value && `whatsapp:${value.replace(/^whatsapp:/, '')}`;
    const from = address(env.TWILIO_PHONE_NUMBER);
    const to = address(env.ALERT_DESTINATION_PHONE);
    return env.TWILIO_SID && env.TWILIO_AUTH_TOKEN && from && to && from !== to ? { from, to } : null;
}

export function makeAlerter({ supabase, mailer, env }) {
    /** Returns the delivery status, or null when there is nothing to alert about. */
    return async ({ videoId: id, user, hasEmergency, verdict, snapshot_path, smsSummary }) => {
        let alertStatus = null;
        if (hasEmergency) {
            const { data: earlier } = await supabase
                .from('alert_messages').select('delivery_status').eq('video_id', id);
            if (alreadyAlerted(earlier)) alertStatus = 'already_sent';
        }
        if (hasEmergency && !alertStatus) {
            const delivered = []; // one true/false per channel we try
            const { data: videoData } = await supabase
                .from('videos')
                .select('*')
                .eq('id', id)
                .single();

            const recipient = alertRecipient(user, videoData?.email, env.EMAIL_USER);

            const locationStr = videoData ?
                `${videoData.road_name || 'Unknown Road'}, ${videoData.city || 'City'}, ${videoData.pincode || ''}` :
                'Unknown Location';

            const mapLink = videoData && videoData.pincode ?
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationStr)}` : '';

            const severity = verdict.severity || 'Not assessed';
            const alertMsg = `
🚨 TRAFFIC ACCIDENT ALERT 🚨
Time: ${new Date().toLocaleString()}
Location: ${locationStr}
Severity (AI estimate): ${severity}
Detected: ${verdict.type}. ${verdict.reason}

VIEW LOCATION: ${mapLink}
SNAPSHOT: ${snapshot_path || 'Not Available'}
            `;

            console.log("--- TRIGGERING ALERTS ---");

            // 3a. Send Email (Nodemailer)
            if (mailer.configured) {
                // Construct HTML Email Template
                // Email content: Use the Summary, but format it slightly for HTML
                // Replace newlines with <br> for the email body
                const htmlContent = accidentEmail({ smsSummary, locationStr, mapLink, snapshot_path, severity });

                // Prepare attachments if snapshot exists
                const attachments = [];
                if (snapshot_path && fs.existsSync(snapshot_path)) {
                    attachments.push({
                        filename: 'accident_snapshot.jpg',
                        path: snapshot_path,
                        cid: 'accident_snapshot' // SAME cid value as in the html img src
                    });
                }

                console.log("--- Attempting to Send Email ---");
                console.log("Sending through relay:", !!env.MAIL_RELAY_URL);

                await mailer.send({
                    to: recipient,
                    subject: `🚨 ACCIDENT ALERT at ${videoData?.city || 'Unknown'}`,
                    html: htmlContent, // Use HTML instead of text
                    attachments: attachments // Add embedded image
                })
                    .then(() => delivered.push(true))
                    .catch(err => { delivered.push(false); console.error("Email API Failed:", err.message); });
            } else {
                console.log("Email skipped: mail is not set up");
            }

            // 3b. Send WhatsApp (Twilio). It goes to the owner's phone, so only for their own videos.
            const whatsapp = isSuper(user) ? whatsappRoute(env) : null;
            if (whatsapp) {
                const client = twilio(env.TWILIO_SID, env.TWILIO_AUTH_TOKEN);

                // Use the Short SMS Summary from AI, or fallback to generic alert
                const whatsappBody = smsSummary ?
                    `🚨 *SMARTWAY ALERT* 🚨\n${smsSummary}\n\n📍 ${locationStr}\n🔗 ${mapLink}` :
                    alertMsg;

                await client.messages.create({
                    body: whatsappBody,
                    ...whatsapp
                })
                    .then(() => delivered.push(true))
                    .catch(err => { delivered.push(false); console.error("Twilio API Error:", err.message); });
            }

            // 4. Log to Alert Messages Table
            alertStatus = deliveryStatus(delivered);
            const { error: alertError } = await supabase
                .from('alert_messages')
                .insert([{
                    video_id: id,
                    type: 'Emergency',
                    message: alertMsg,
                    recipient,
                    delivery_status: alertStatus,
                    owner_email: user.email
                }]);

            if (alertError) console.error("Failed to log alert message:", alertError);
        }

        return alertStatus;
    };
}
