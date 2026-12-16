// Builds the server: shared services first, then each module's routes.
import { createClient } from '@supabase/supabase-js';
import cors from 'cors';
import express from 'express';
import { makeAlerter } from './modules/alerts/index.js';
import { emergenciesRouter, makeVerifier, snapshotsRouter } from './modules/incidents/index.js';
import { makeDailyLimit, makeRequireRole, membersRouter } from './modules/members/index.js';
import { makeReportWriter } from './modules/reports/index.js';
import { trafficRouter } from './modules/traffic/index.js';
import { uploadErrorHandler, videosRouter } from './modules/videos/index.js';
import { allowedOrigins } from './shared/env.js';
import { makeMailer } from './shared/mail.js';
import { generalLimit } from './shared/security.js';
import { makeStorage } from './shared/storage.js';

export function createApp(env = process.env) {
    const app = express();
    app.set('trust proxy', 1); // Render sits behind a proxy; needed for per-IP rate limits
    app.use(cors({ origin: allowedOrigins }));
    app.use('/api', generalLimit);
    app.use(express.json());

    // Server-side client. The service role key bypasses RLS and must never reach the browser.
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const storage = makeStorage(supabase);
    const mailer = makeMailer(env);
    const requireRole = makeRequireRole(supabase, { sendMail: mailer.send, appUrl: allowedOrigins[0] });
    // Every record has an owner, and each person works only with their own.
    const signedIn = requireRole('super_admin', 'admin');

    app.get('/', (req, res) => {
        res.send('SmartTraffic Backend is running');
    });
    // Who am I, and what am I allowed to do?
    app.get('/api/me', signedIn, (req, res) => res.json(req.user));

    app.use('/api', membersRouter(supabase, requireRole));
    app.use('/api', snapshotsRouter({ supabase, storage, signedIn }));
    app.use('/api', emergenciesRouter({ supabase, signedIn }));
    const dailyLimit = makeDailyLimit(supabase);
    app.use('/api', trafficRouter({ supabase, signedIn, dailyLimit }));
    app.use('/api', videosRouter({
        supabase,
        storage,
        signedIn,
        dailyLimit,
        verifyAccident: makeVerifier(env),
        writeReport: makeReportWriter(env),
        sendAlert: makeAlerter({ supabase, mailer, env }),
    }));

    app.use(uploadErrorHandler);
    return app;
}
