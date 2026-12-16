// Talking to the AI engine.
import axios from 'axios';
import crypto from 'crypto';
import { AI_SECRET } from './env.js';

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

async function ask(route, body, timeout) {
    const { data } = await axios.post(`${process.env.AI_ENGINE_URL}/api/${route}/`, body, { headers: aiHeaders, timeout });
    return data;
}

export const firstFrame = (filename) => ask('first_frame', { filename }, 2 * 60 * 1000);
// tracking every few frames is slow on a small server
export const countTraffic = (filename, line) => ask('count_traffic', { filename, line }, 30 * 60 * 1000);
