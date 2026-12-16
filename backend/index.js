import { GoogleGenerativeAI } from '@google/generative-ai';
import { createClient } from '@supabase/supabase-js';
import axios from 'axios';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import { OpenAI } from 'openai';
import FormData from 'form-data'; // For sending files to AI engine
import nodemailer from 'nodemailer';
import path from 'path';
import twilio from 'twilio';

dotenv.config();

// Imported after dotenv so it can validate the environment.
const {
    aiHeaders, allowedOrigins, createStreamTicket, escapeHtml, expensiveLimit, generalLimit,
    mediaUpload, snapshotName, uploadErrorHandler, zipUpload,
} = await import('./security.js');
const {
    alertRecipient, isSuper, makeDailyLimit, makeRequireRole, maySeeSnapshot, membersRouter,
} = await import('./access.js');
import { alreadyAlerted, deliveryStatus, needsAlert, trafficLogRow } from './incidents.js';
import { makeOwnerMailer } from './mail.js';
import { makeStorage } from './storage.js';

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.set('trust proxy', 1); // Render sits behind a proxy; needed for per-IP rate limits
app.use(cors({ origin: allowedOrigins }));
app.use('/api', generalLimit);
app.use(express.json());

// Server-side client. The service role key bypasses RLS and must never reach the browser.
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
});

const storage = makeStorage(supabase);
const sendOwnerMail = makeOwnerMailer(process.env);
const requireRole = makeRequireRole(supabase, { sendMail: sendOwnerMail, appUrl: allowedOrigins[0] });
const signedIn = requireRole('super_admin', 'admin');
const superOnly = requireRole('super_admin');
const dailyLimit = makeDailyLimit(supabase);
// Every record has an owner, and each person works only with their own.

// Gemini Client model: "gemini-2.5-flash", 
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: { responseMimeType: "application/json" }
});

// --- Routes ---

app.get('/', (req, res) => {
    res.send('SmartTraffic Backend is running');
});

// Who am I, and what am I allowed to do?
app.get('/api/me', signedIn, (req, res) => res.json(req.user));

app.use('/api', membersRouter(supabase, requireRole));

// Snapshots are private.
app.get('/api/snapshots/:name', signedIn, async (req, res) => {
    const name = snapshotName(req.params.name);
    if (!name) return res.status(404).json({ error: 'Not found' });

    const allowed = await maySeeSnapshot(supabase, req.user, name).catch(() => false);
    if (!allowed) return res.status(404).json({ error: 'Not found' });

    const local = await storage.localSnapshot(name).catch(() => null);
    if (!local) return res.status(404).json({ error: 'Not found' });
    res.set('Cache-Control', 'private, max-age=300');
    res.sendFile(path.resolve(local), (err) => {
        if (err && !res.headersSent) res.status(404).json({ error: 'Not found' });
    });
});

// Short-lived permission to open the live detection stream for one video.
app.post('/api/videos/:id/stream-ticket', signedIn, async (req, res) => {
    const { data: video, error } = await supabase
        .from('videos')
        .select('filepath')
        .eq('id', req.params.id)
        .eq('owner_email', req.user.email)
        .single();
    if (error || !video) return res.status(404).json({ error: 'Video not found' });
    res.json(createStreamTicket(video.filepath));
});

// One traffic log per video: saving again updates it instead of adding another.
async function saveTrafficLog(row) {
    const { data: existing, error: findError } = await supabase
        .from('traffic_logs')
        .select('id')
        .eq('video_id', row.video_id)
        .order('created_at', { ascending: false })
        .limit(1);
    if (findError) throw findError;

    const table = supabase.from('traffic_logs');
    const { error } = existing?.length ? await table.update(row).eq('id', existing[0].id) : await table.insert([row]);
    if (error) throw error;
}

// Runs after the upload has been answered, so long videos cannot time out the request.
// An incident found here is recorded but nobody is alerted until a person saves it.
async function analyzeUpload(videoId, filename, owner) {
    // Only touch a video that is still waiting: a person may have saved results meanwhile.
    const finish = (changes) => supabase
        .from('videos').update(changes).eq('id', videoId).eq('status', 'processing').select('id');
    try {
        const { data: result } = await axios.post(`${process.env.AI_ENGINE_URL}/api/process_video/`,
            { filename }, { headers: aiHeaders, timeout: 10 * 60 * 1000 });
        if (result.status !== 'success') throw new Error('AI engine returned no result');

        const { snapshot, ...summary } = result.summary;
        const { data: updated, error } = await finish({ status: 'processed', analysis_summary: summary });
        if (error) throw error;

        if (updated.length && needsAlert(summary)) {
            const name = snapshotName(snapshot);
            const row = trafficLogRow(videoId, summary, { snapshotPath: name && `uploads/${name}` });
            await saveTrafficLog({ ...row, owner_email: owner });
        }
    } catch (err) {
        console.error('AI Processing Failed:', err.response?.data?.detail || err.message);
        await finish({ status: 'analysis_failed' });
    }
}

// --- Video Management Endpoints (The Core of the New Architecture) ---

// 2. Upload Video -> Store it -> Save DB Record -> Analyze in the background
app.post('/api/videos', expensiveLimit, signedIn, dailyLimit('upload'), mediaUpload.single('video'), async (req, res) => {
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
app.get('/api/videos', signedIn, async (req, res) => {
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

// 3a. List Emergencies (New Endpoint)
app.get('/api/emergencies', signedIn, async (req, res) => {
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

// 4. Delete Video
app.delete('/api/videos/:id', signedIn, async (req, res) => {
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

// 5. Update Analysis (For saving results from Simulation Page)
app.put('/api/videos/:id/analysis', expensiveLimit, signedIn, dailyLimit('report'), async (req, res) => {
    try {
        const { id } = req.params;
        // MUST use 'let' because we update analysis_summary with AI results
        let { analysis_summary } = req.body;
        if (!analysis_summary || typeof analysis_summary !== 'object' || Array.isArray(analysis_summary)) {
            return res.status(400).json({ error: 'analysis_summary must be an object' });
        }

        // Check ownership before spending anything on Gemini or alerts
        const { data: owned } = await supabase
            .from('videos').select('id').eq('id', id).eq('owner_email', req.user.email);
        if (!owned?.length) return res.status(404).json({ error: 'Video not found' });

        // Never use a client-supplied path. Only accept the name of a snapshot we
        // generated, and always resolve it inside uploads/.
        let snapshot_path = null;
        if (req.body.snapshot_path) {
            const name = snapshotName(req.body.snapshot_path);
            if (!name || !await maySeeSnapshot(supabase, req.user, name)) {
                return res.status(400).json({ error: 'Invalid snapshot reference' });
            }
            snapshot_path = `uploads/${name}`;
            // Gemini and the email need the picture on this server's disk
            await storage.localSnapshot(name);
        }

        let aiReport = "AI Report not generated (Missing Key or Snapshot)";

        // DEBUGGING LOGS
        console.log("--- Analysis Request Debug ---");
        console.log("Has API Key:", !!process.env.OPENROUTER_API_KEY);
        console.log("Snapshot Path:", snapshot_path);
        console.log("File Exists:", snapshot_path ? fs.existsSync(snapshot_path) : "N/A");

        // --- Google Gemini Integration ---
        if (process.env.GEMINI_API_KEY) {
            try {
                const trafficLightCount = analysis_summary['traffic light'] || analysis_summary['traffic_light'] || 0;

                const promptText = `
                    **Advanced Traffic Analysis Request**
                    
                    **Context**: Smart Traffic Management System.
                    **Input Data**: ${JSON.stringify(analysis_summary)}
                    
                    CRITICAL INSTRUCTION - VISUAL FORENSICS:
                    Analyze the included snapshot image with extreme scrutiny for:
                    1. **FIRE / SMOKE**: Any vehicle on fire or emitting thick smoke constitutes a "FIRE ACCIDENT".
                    2. **SEVERE DEFORMITY**: Vehicles that are "creased", "shape out", crushed, or have major structural damage.
                    3. **Unusual Orientation**: Vehicles upside down, on their side, overturned, or facing perpendicular (rollovers).
                    4. **Police/Emergency Vehicles**: Check for light bars, sirens, or specific liveries.

                    **Task**: Analyze the provided data` + (snapshot_path ? " and the surveillance snapshot" : "") + ` to provide a detailed safety report.
                    
                    **REQUIRED OUTPUT FORMAT (JSON ONLY)**:
                    You must return a valid JSON object with exactly three keys:
                    1. "updated_data": An object containing corrected counts and alerts based on visual evidence.
                       - If fire detected: { "ACCIDENT": 1, "alerts": ["Fire Accident Detected"] }
                       - If overturned vehicle: { "ACCIDENT": 1, "alerts": ["Rollover Accident Detected"] }
                       - If police visible: { "police": 1 }
                       - Merge these with initial input.
                    
                    2. "html_report": A string containing an HTML-formatted detailed report. Use <h3>, <ul>, <li>, <strong> tags.
                       - Section 1: Infrastructure.
                       - Section 2: Visual Evidence (Mention Fire/Smoke/Orientation if present).
                       - Section 3: Accident Analysis.
                       - Section 4: Recommendations.
                    
                    3. "sms_summary": A concise plain-text summary (max 160 chars).
                       - Example: "🚨 FIRE ACCIDENT: Vehicle on fire at [Location]. Emergency services required."
                    
                    Do NOT include markdown code blocks. Just the raw JSON object.
                `;

                let promptParts = [promptText];

                if (snapshot_path && fs.existsSync(snapshot_path)) {
                    // Vision Request
                    const imageBuffer = fs.readFileSync(snapshot_path);
                    const imagePart = {
                        inlineData: {
                            data: imageBuffer.toString('base64'),
                            mimeType: "image/jpeg"
                        }
                    };
                    promptParts.push(imagePart);
                } else {
                    console.log("Generating Text-Only Report (No Snapshot)");
                }

                const result = await model.generateContent(promptParts);
                const response = await result.response;
                const jsonText = response.text();

                try {
                    // Clean up potential markdown and extract JSON object
                    let cleanJson = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();
                    const firstBrace = cleanJson.indexOf('{');
                    const lastBrace = cleanJson.lastIndexOf('}');

                    if (firstBrace !== -1 && lastBrace !== -1) {
                        cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
                    }

                    const parsed = JSON.parse(cleanJson);

                    aiReport = parsed.html_report;      // For Email & Web
                    var smsSummary = parsed.sms_summary; // For WhatsApp

                    // Merge Vision Corrections into Analysis Data
                    if (parsed.updated_data) {
                        analysis_summary = { ...analysis_summary, ...parsed.updated_data };

                        // Merge alerts array specifically to avoid overwrite
                        if (parsed.updated_data.alerts && analysis_summary.alerts) {
                            // Combine unique alerts
                            const combinedAlerts = new Set([...analysis_summary.alerts, ...parsed.updated_data.alerts]);
                            analysis_summary.alerts = Array.from(combinedAlerts);
                        }
                    }
                } catch (e) {
                    console.error("Failed to parse Gemini JSON:", e);
                    aiReport = jsonText; // Fallback to raw text
                    smsSummary = "Alert: Accident / Incident detected. See email for details.";
                }

                console.log("Gemini Report Generated (JSON Mode)");

            } catch (aiError) {
                console.error("Gemini Failed:", aiError.message);
                aiReport = "AI Analysis Failed: " + aiError.message;
            }
        }

        // 1. Update Video Record
        const { data: video, error } = await supabase
            .from('videos')
            .update({
                status: 'processed',
                analysis_summary
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        // 2. Record it for the dashboard and reports
        const hasEmergency = needsAlert(analysis_summary);
        try {
            const row = trafficLogRow(id, analysis_summary, { snapshotPath: snapshot_path, aiReport });
            await saveTrafficLog({ ...row, owner_email: req.user.email });
        } catch (logError) {
            // Still alert: a database problem must not silence an accident.
            console.error('Failed to save traffic log:', logError.message);
        }

        // --- ALERTING SYSTEM (Email + WhatsApp) ---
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

            const recipient = alertRecipient(req.user, videoData?.email, process.env.EMAIL_USER);

            const locationStr = videoData ?
                `${videoData.road_name || 'Unknown Road'}, ${videoData.city || 'City'}, ${videoData.pincode || ''}` :
                'Unknown Location';

            const mapLink = videoData && videoData.pincode ?
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationStr)}` : '';

            const alertMsg = `
🚨 CRITICAL TRAFFIC ACCIDENT ALERT 🚨
Time: ${new Date().toLocaleString()}
Location: ${locationStr}
Severity: HIGH
Detected: ${analysis_summary['ACCIDENT'] || 1} Vehicle(s) involved.

VIEW LOCATION: ${mapLink}
SNAPSHOT: ${snapshot_path || 'Not Available'}
            `;

            console.log("--- TRIGGERING ALERTS ---");

            // 3a. Send Email (Nodemailer)
            if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
                const transporter = nodemailer.createTransport({
                    service: 'gmail',
                    auth: {
                        user: process.env.EMAIL_USER,
                        pass: process.env.EMAIL_PASS ? process.env.EMAIL_PASS.replace(/"/g, '') : process.env.EMAIL_PASS
                    }
                });

                // Construct HTML Email Template
                // Email content: Use the Summary, but format it slightly for HTML
                // Replace newlines with <br> for the email body
                const emailBodyHtml = smsSummary ? escapeHtml(smsSummary).replace(/\n/g, '<br>') : "Accident Detected";

                const htmlContent = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #d32f2f; color: white; padding: 20px; text-align: center;">
                        <h1 style="margin: 0; font-size: 24px;">🚨 CRITICAL ACCIDENT ALERT</h1>
                        <p style="margin: 5px 0 0 0; font-size: 14px;">Immediate Attention Required</p>
                    </div>
                    
                    <div style="padding: 20px;">
                        <div style="background-color: #fff3f3; padding: 15px; border-left: 5px solid #d9534f; margin-bottom: 20px;">
                            <h3 style="margin: 0 0 10px 0; color: #c62828; font-size: 18px;">Incident Summary</h3>
                            <p style="font-size: 16px; color: #333; line-height: 1.6;">${emailBodyHtml}</p>
                        </div>
                        
                        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                            <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px; color: #666;">Time:</td>
                                <td style="padding: 10px; font-weight: bold;">${new Date().toLocaleString()}</td>
                            </tr>
                            <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px; color: #666;">Location:</td>
                                <td style="padding: 10px; font-weight: bold;">${escapeHtml(locationStr)}</td>
                            </tr>
                            <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px; color: #666;">Severity:</td>
                                <td style="padding: 10px; font-weight: bold; color: #d32f2f;">HIGH</td>
                            </tr>
                        </table>

                        ${snapshot_path ?
                        `<div style="margin-bottom: 20px; text-align: center;">
                            <img src="cid:accident_snapshot" alt="Accident Snapshot" style="max-width: 100%; border-radius: 4px; border: 1px solid #ccc;">
                         </div>` : ''
                    }

                        <div style="text-align: center; margin-top: 30px;">
                            <a href="${mapLink}" style="background-color: #1976d2; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">View Location on Maps</a>
                        </div>
                        
                         <div style="text-align: center; margin-top: 15px;">
                            <p style="color: #666; font-size: 12px;">Login to the SmartWay Dashboard for the full forensic report.</p>
                        </div>
                    </div>
                    
                    <div style="background-color: #f5f5f5; padding: 15px; text-align: center; color: #666; font-size: 12px; border-top: 1px solid #e0e0e0;">
                        SmartWay Traffic AI • Automated Alert System
                    </div>
                </div>
                `;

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
                console.log("EMAIL_USER defined:", !!process.env.EMAIL_USER);

                await transporter.sendMail({
                    from: process.env.EMAIL_USER,
                    to: recipient,
                    subject: `🚨 ACCIDENT ALERT at ${videoData?.city || 'Unknown'}`,
                    html: htmlContent, // Use HTML instead of text
                    attachments: attachments // Add embedded image
                })
                    .then(() => delivered.push(true))
                    .catch(err => { delivered.push(false); console.error("Email API Failed:", err.message); });
            } else {
                console.log("Email skipped: Credentials missing");
            }

            // 3b. Send WhatsApp (Twilio). It goes to the owner's phone, so only for their own videos.
            if (isSuper(req.user) && process.env.TWILIO_SID && process.env.TWILIO_AUTH_TOKEN) {
                const client = twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH_TOKEN);
                const destPhone = process.env.ALERT_DESTINATION_PHONE || process.env.TWILIO_PHONE_NUMBER; // Fallback

                // Use the Short SMS Summary from AI, or fallback to generic alert
                const whatsappBody = smsSummary ?
                    `🚨 *SMARTWAY ALERT* 🚨\n${smsSummary}\n\n📍 ${locationStr}\n🔗 ${mapLink}` :
                    alertMsg;

                await client.messages.create({
                    body: whatsappBody,
                    from: `whatsapp:${process.env.TWILIO_PHONE_NUMBER}`,
                    to: `whatsapp:${destPhone}`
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
                    owner_email: req.user.email
                }]);

            if (alertError) console.error("Failed to log alert message:", alertError);
        }

        res.json({ message: 'Analysis updated and logged', video, ai_report: aiReport, alert_status: alertStatus });
    } catch (error) {
        console.error('Update Analysis Error:', error);
        res.status(500).json({ error: 'Failed to update analysis' });
    }
});

// --- Legacy & Control Endpoints ---

// =========================
// SUMO SIMULATION ENDPOINTS
// =========================

// 6. Proxy to AI Engine for SUMO Upload & Save to DB
// Since Express uses multer, we intercept the file and pass it to Python
app.post('/api/sumo/analyze', expensiveLimit, signedIn, dailyLimit('sumo'), zipUpload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No ZIP file uploaded' });

        const formData = new FormData();
        formData.append('file', fs.createReadStream(req.file.path), {
            filename: req.file.originalname,
            contentType: 'application/zip'
        });

        // 1. Send to Python AI Engine
        const aiResponse = await axios.post(`${process.env.AI_ENGINE_URL}/api/sumo/upload`, formData, {
            headers: { ...formData.getHeaders(), ...aiHeaders }
        });

        const analysisData = aiResponse.data.data; // The returned JSON from python

        // 2. Save Result to Database
        const { data: dbRecord, error } = await supabase
            .from('sumo_sessions')
            .insert([{
                owner_email: req.user.email,
                session_id: aiResponse.data.session_id,
                network_name: analysisData.network_name,
                junction_count: analysisData.junction_count,
                total_vehicles: analysisData.total_vehicles_simulated,
                emergency_detected: analysisData.emergency_detected,
                vehicle_summary: analysisData.vehicle_summary,
                junction_data: analysisData.junction_data
            }])
            .select()
            .single();

        if (error) console.error("DB Insert Error for SUMO:", error);

        // Clean up temp file
        fs.unlinkSync(req.file.path);

        res.json({
            message: 'Analysis complete',
            db_record: dbRecord,
            analysis: analysisData
        });

    } catch (error) {
        console.error('SUMO Analyze Error:', error.response?.data || error.message);
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(500).json({ error: 'Simulation Analysis Failed' });
    }
});

// 7. Get Past SUMO Sessions
app.get('/api/sumo/sessions', signedIn, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sumo_sessions').select('*').eq('owner_email', req.user.email)
            .order('created_at', { ascending: false });

        if (error) throw error;
        res.json(data);
    } catch (error) {
        console.error("List SUMO Sessions Error:", error);
        res.status(500).json({ error: 'Failed to fetch sessions' });
    }
});


// Manual Traffic Override (one shared state in the AI engine)
app.post('/api/override', superOnly, async (req, res) => {
    try {
        const { junction_id, action } = req.body;
        const aiResponse = await axios.post(`${process.env.AI_ENGINE_URL}/traffic/override`, {
            junction_id,
            action,
            mode: 'MANUAL'
        }, { headers: aiHeaders });
        res.json(aiResponse.data);
    } catch (error) {
        console.error('Override Error:', error.message);
        res.status(500).json({ error: 'Failed to apply override' });
    }
});

app.use(uploadErrorHandler);

// Start Server
app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
