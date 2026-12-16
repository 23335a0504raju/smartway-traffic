// Settings the server cannot run without. Import this before using any of them.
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

export const AI_SECRET = process.env.AI_SHARED_SECRET;

export const allowedOrigins = process.env.FRONTEND_URL
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
