import rateLimit from 'express-rate-limit';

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

const limiter = (limit) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again in a few minutes' },
});
export const generalLimit = limiter(600);
export const expensiveLimit = limiter(40);
