import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'AI_SHARED_SECRET', 'FRONTEND_URL'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(', ')}. See .env.example`);
    process.exit(1);
}
if (process.env.AI_SHARED_SECRET.length < 32) {
    console.error('AI_SHARED_SECRET must be at least 32 characters.');
    process.exit(1);
}

const AI_SECRET = process.env.AI_SHARED_SECRET;

export const allowedOrigins = process.env.FRONTEND_URL
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

/** Headers that prove a request to the AI engine comes from this backend. */
export const aiHeaders = { 'X-Internal-Secret': AI_SECRET };

/**
 * EventSource cannot send headers, so the browser gets a short-lived signature
 * that lets it open the live stream for one specific stored file.
 */
export function createStreamTicket(file, ttlSeconds = 120) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = crypto.createHmac('sha256', AI_SECRET).update(`${file}.${exp}`).digest('hex');
    return { file, exp, sig };
}

/**
 * Middleware factory: the caller must send a valid Supabase access token and
 * their email must be listed in app_users with one of the given roles.
 */
export function makeRequireRole(supabase) {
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
            const { data: rows, error: roleError } = await supabase
                .from('app_users')
                .select('role')
                .eq('email', email);
            if (roleError) throw roleError;

            const role = rows?.[0]?.role;
            if (!role || !roles.includes(role)) {
                return res.status(403).json({ error: 'You do not have access to this action' });
            }

            req.user = { email, role };
            next();
        } catch (err) {
            console.error('Auth check failed:', err.message);
            res.status(503).json({ error: 'Could not verify access, try again' });
        }
    };
}

/** Returns the bare snapshot filename, or null if it is not one of ours. */
export function snapshotName(value) {
    if (typeof value !== 'string') return null;
    const name = value.split(/[\\/]/).pop();
    return /^snapshot_[a-f0-9]{8,64}\.jpg$/.test(name) ? name : null;
}

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
}

const MB = 1024 * 1024;

function makeUpload(extensions, maxBytes) {
    return multer({
        dest: 'uploads/',
        limits: { fileSize: maxBytes, files: 1, fields: 20 },
        fileFilter: (req, file, cb) => {
            if (extensions.includes(path.extname(file.originalname).toLowerCase())) return cb(null, true);
            const err = new Error(`File type not allowed. Accepted: ${extensions.join(', ')}`);
            err.status = 415;
            cb(err);
        },
    });
}

export const mediaUpload = makeUpload(
    ['.mp4', '.avi', '.mov', '.mkv', '.webm', '.jpg', '.jpeg', '.png', '.webp', '.bmp'], 50 * MB); // Supabase's free plan limit per file
export const zipUpload = makeUpload(['.zip'], 20 * MB);

const limiter = (limit) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again in a few minutes' },
});
export const generalLimit = limiter(600);
export const expensiveLimit = limiter(40);

export function uploadErrorHandler(err, req, res, next) {
    if (err instanceof multer.MulterError) {
        return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
            .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : 'Invalid upload' });
    }
    if (err.status === 415) return res.status(415).json({ error: err.message });
    next(err);
}
