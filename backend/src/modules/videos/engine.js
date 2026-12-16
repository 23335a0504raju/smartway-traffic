// Talking to the AI engine.
import axios from 'axios';
import crypto from 'crypto';
import { AI_SECRET } from '../../shared/env.js';

/** Headers that prove a request to the AI engine comes from this backend. */
const aiHeaders = { 'X-Internal-Secret': AI_SECRET };

/**
 * EventSource cannot send headers, so the browser gets a short-lived signature
 * that lets it open the live stream for one specific stored file.
 */
export function createStreamTicket(file, ttlSeconds = 120) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = crypto.createHmac('sha256', AI_SECRET).update(`${file}.${exp}`).digest('hex');
    return { file, exp, sig };
}

export async function processVideo(filename) {
    const { data } = await axios.post(`${process.env.AI_ENGINE_URL}/api/process_video/`,
        { filename }, { headers: aiHeaders, timeout: 10 * 60 * 1000 });
    return data;
}
