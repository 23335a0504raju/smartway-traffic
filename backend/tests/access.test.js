// Runs the real backend against a small in-memory stand-in for Supabase, so no
// real database, mail or AI service is involved.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const SECRET = 'test-secret-that-is-at-least-32-characters';
const OWNER = 'owner@example.com';
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';
const SHOT = `snapshot_${'a'.repeat(32)}.jpg`;

let db;
const seed = () => ({
    app_members: [
        { email: OWNER, role: 'super_admin', status: 'approved', notified_at: null },
        { email: ALICE, role: 'admin', status: 'approved', notified_at: null },
        { email: BOB, role: 'admin', status: 'approved', notified_at: null },
    ],
    videos: [
        { id: 'v-owner', owner_email: OWNER, filepath: 'f0', filename: 'owner.mp4' },
        { id: 'v-alice', owner_email: ALICE, filepath: 'f1', filename: 'alice.mp4', email: 'stranger@example.com' },
    ],
    traffic_logs: [
        { id: 't-alice', owner_email: ALICE, video_id: 'v-alice', emergency_detected: true, snapshot_url: `uploads/${SHOT}` },
    ],
    alert_messages: [],
    usage_events: [],
});

const matches = (row, params) => [...params].every(([key, filter]) => {
    if (['select', 'order', 'limit', 'on_conflict', 'columns'].includes(key)) return true;
    const [op, ...rest] = filter.split('.');
    const value = rest.join('.');
    if (op === 'eq') return String(row[key]) === value;
    if (op === 'is') return value === 'null' && row[key] == null;
    if (op === 'gte') return row[key] >= value;
    if (op === 'like') return String(row[key]).endsWith(value.replace(/^%/, ''));
    throw new Error(`fake database: unsupported filter ${op}`);
});

const fake = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
        const url = new URL(req.url, 'http://fake');
        const send = (status, data) => {
            res.writeHead(status, { 'Content-Type': 'application/json' });
            res.end(data === undefined ? '' : JSON.stringify(data));
        };
        if (url.pathname === '/auth/v1/user') {
            const email = req.headers.authorization.replace('Bearer ', '');
            return send(200, { id: email, email, email_confirmed_at: '2026-01-01' });
        }
        if (url.pathname.startsWith('/storage/')) return send(req.method === 'GET' ? 404 : 200, { Key: 'k' });
        // stands in for the AI engine
        if (url.pathname === '/api/count_traffic/') return send(200, { seconds: 10, directions: {}, crossings: [], warnings: [] });
        if (url.pathname === '/api/process_video/') {
            return send(200, { status: 'success', summary: { car: 2, person: 3, max_vehicles: 2, emergency: false, snapshot: null, frames: [] } });
        }

        const name = url.pathname.replace('/rest/v1/', '');
        const table = db[name];
        let rows = table.filter((row) => matches(row, url.searchParams));
        if (req.method === 'POST') {
            const key = url.searchParams.get('on_conflict');
            rows = [].concat(JSON.parse(body))
                .filter((row) => !key || !table.some((old) => old[key] === row[key]))
                .map((row) => ({
                    id: `new-${table.length}`, created_at: new Date().toISOString(),
                    ...(name === 'app_members' && { status: 'pending', notified_at: null }),
                    ...row,
                }));
            table.push(...rows);
        } else if (req.method === 'PATCH') {
            rows.forEach((row) => Object.assign(row, JSON.parse(body)));
        } else if (req.method === 'DELETE') {
            db[name] = table.filter((row) => !rows.includes(row));
        }
        if (req.headers.accept?.includes('pgrst.object')) {
            return rows.length === 1 ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'not one row' });
        }
        return send(req.method === 'POST' ? 201 : 200, rows);
    });
});

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

let server;
let base;
let fakeUrl;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'smartway-test-'));

before(async () => {
    fakeUrl = `http://127.0.0.1:${await listen(fake)}`;
    const spare = http.createServer();
    const port = await listen(spare);
    spare.close();
    Object.assign(process.env, { AI_SHARED_SECRET: SECRET, SUPABASE_URL: fakeUrl, SUPABASE_SERVICE_ROLE_KEY: 'x', FRONTEND_URL: 'http://app.test' });
    // started in an empty folder so the real .env is never read
    server = spawn(process.execPath, [fileURLToPath(new URL('../index.js', import.meta.url))], {
        cwd: work,
        env: { ...process.env, PORT: port, AI_ENGINE_URL: fakeUrl, GEMINI_API_KEY: '', EMAIL_USER: '', EMAIL_PASS: '', TWILIO_SID: '', TWILIO_AUTH_TOKEN: '' },
        stdio: 'ignore',
    });
    base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i++) {
        if (await fetch(base).then((r) => r.ok, () => false)) return;
        await sleep(100);
    }
    throw new Error('backend did not start');
});

after(() => {
    server.kill();
    fake.close();
});

beforeEach(() => { db = seed(); });

async function call(user, method, url, body) {
    const res = await fetch(base + url, {
        method,
        headers: { ...(user && { Authorization: `Bearer ${user}` }), 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
}
const ids = async (user, url) => (await call(user, 'GET', url)).body.map((row) => row.id);

test('everyone lists only their own records, the super admin included', async () => {
    assert.deepEqual(await ids(ALICE, '/api/videos'), ['v-alice']);
    assert.deepEqual(await ids(OWNER, '/api/videos'), ['v-owner']);
    assert.deepEqual(await ids(BOB, '/api/videos'), []);
    assert.deepEqual(await ids(BOB, '/api/emergencies'), []);
});

test('an admin cannot touch another person\'s video', async () => {
    for (const id of ['v-owner', 'v-alice']) {
        assert.equal((await call(BOB, 'DELETE', `/api/videos/${id}`)).status, 404);
        assert.equal((await call(BOB, 'POST', `/api/videos/${id}/stream-ticket`)).status, 404);
        assert.equal((await call(BOB, 'PUT', `/api/videos/${id}/analysis`, { analysis_summary: { ACCIDENT: 1 } })).status, 404);
    }
    assert.equal(db.videos.length, 2);
    assert.equal(db.alert_messages.length, 0);
});

test('a saved snapshot cannot be read or reused by someone else', async () => {
    assert.equal((await call(BOB, 'GET', `/api/snapshots/${SHOT}`)).status, 404);
    db.videos.push({ id: 'v-bob', owner_email: BOB, filepath: 'f2' });
    const save = await call(BOB, 'PUT', '/api/videos/v-bob/analysis', { analysis_summary: {}, snapshot_path: SHOT });
    assert.equal(save.status, 400);
});

test('an admin\'s alert goes only to their own address', async () => {
    db.videos[1].analysis_summary = { verification: { status: 'confirmed', type: 'COLLISION', reason: 'r' } };
    const save = await call(ALICE, 'PUT', '/api/videos/v-alice/analysis', { analysis_summary: { ACCIDENT: 1 } });
    assert.equal(save.status, 200);
    assert.deepEqual(db.alert_messages.map((a) => [a.recipient, a.owner_email]), [[ALICE, ALICE]]);
});

test('the browser cannot declare an accident; only the stored AI verdict counts', async () => {
    const forged = { ACCIDENT: 1, accident_type: 'FIRE', emergency: true, verification: { status: 'confirmed', type: 'FIRE' } };
    const save = () => call(ALICE, 'PUT', '/api/videos/v-alice/analysis', { analysis_summary: forged });

    // no verdict yet and nothing to check it with: needs review, no alert
    assert.equal((await save()).body.video.analysis_summary.verification.status, 'unavailable');
    db.videos[1].analysis_summary = { verification: { status: 'clear', reason: 'Traffic only.' } };
    assert.equal((await save()).body.alert_status, null);
    assert.equal(db.alert_messages.length, 0);

    db.videos[1].analysis_summary = { verification: { status: 'confirmed', type: 'ROLLOVER', reason: 'r' } };
    await call(ALICE, 'PUT', '/api/videos/v-alice/analysis', { analysis_summary: {} });
    assert.equal(db.alert_messages.length, 1);
    assert.equal((await call(BOB, 'POST', '/api/videos/v-alice/verify')).status, 404);
});

test('admins have a daily limit, the super admin does not', async () => {
    const save = (user, video) => call(user, 'PUT', `/api/videos/${video}/analysis`, { analysis_summary: {} });
    for (let i = 0; i < 10; i++) assert.equal((await save(ALICE, 'v-alice')).status, 200);
    assert.equal((await save(ALICE, 'v-alice')).status, 429);
    for (let i = 0; i < 12; i++) assert.equal((await save(OWNER, 'v-owner')).status, 200);
});

test('only the super admin manages users', async () => {
    assert.equal((await call(ALICE, 'GET', '/api/members')).status, 403);
    assert.equal((await call(ALICE, 'PATCH', `/api/members/${BOB}`, { status: 'blocked' })).status, 403);
    assert.equal((await call(OWNER, 'PATCH', `/api/members/${BOB}`, { status: 'blocked' })).status, 200);
    assert.equal((await call(BOB, 'GET', '/api/videos')).status, 403);
    assert.equal((await call(OWNER, 'PATCH', `/api/members/${OWNER}`, { status: 'blocked' })).status, 404);
    assert.equal((await call(null, 'GET', '/api/videos')).status, 401);
});

test('a new person waits, is approved through the signed link, then gets in', { timeout: 15000 }, async (t) => {
    const { approvalLink, makeRequireRole } = await import('../src/modules/members/index.js');
    const sent = [];
    const guard = makeRequireRole(createClient(fakeUrl, 'x'), { sendMail: async (m) => sent.push(m), appUrl: 'http://app.test' });
    const visit = () => new Promise((resolve) => {
        const res = { status: (code) => ({ json: (data) => resolve({ code, ...data }) }) };
        guard('admin')({ get: () => 'Bearer new@example.com' }, res, () => resolve({ code: 200 }));
    });

    const [first, second] = await Promise.all([visit(), visit()]);
    assert.equal(first.status, 'pending');
    assert.equal(second.code, 403);
    await visit();
    assert.equal(sent.length, 1, 'one email per waiting person');

    const link = new URL(sent[0].text.match(/http:\S+/)[0]);
    const request = Object.fromEntries(link.searchParams);
    const decide = (changes) => call(null, 'POST', '/api/approvals', { ...request, decision: 'approve', ...changes });
    assert.equal((await decide({ email: BOB })).status, 403, 'signature covers the address');
    assert.equal((await decide({ sig: 'f'.repeat(64) })).status, 403);
    const expired = new URL(approvalLink('http://app.test', 'new@example.com', Date.now() - 8 * 86400000));
    assert.equal((await call(null, 'POST', '/api/approvals', { ...Object.fromEntries(expired.searchParams), decision: 'approve' })).status, 403);

    assert.equal((await decide()).status, 200);
    assert.equal((await visit()).code, 200);
    assert.equal((await decide({ decision: 'reject' })).status, 409, 'the link cannot change an answer');
});

test('a calm upload is recorded for the dashboard, and saving it keeps one record', async () => {
    const form = new FormData();
    form.append('video', new Blob(['v']), 'calm.mp4');
    const res = await fetch(`${base}/api/videos`, { method: 'POST', headers: { Authorization: `Bearer ${OWNER}` }, body: form });
    assert.equal(res.status, 202);
    const { video } = await res.json();
    const logs = () => db.traffic_logs.filter((l) => l.video_id === video.id);
    for (let i = 0; i < 100 && !logs().length; i++) await sleep(50);
    assert.deepEqual(logs().map((l) => [l.owner_email, l.vehicle_count, l.emergency_detected]), [[OWNER, 2, false]]);

    await call(OWNER, 'PUT', `/api/videos/${video.id}/analysis`, { analysis_summary: { car: 5 } });
    assert.equal(logs().length, 1);
    assert.equal(logs()[0].vehicle_count, 5);
    assert.equal(db.videos.find((v) => v.id === video.id).analysis_summary.max_vehicles, 2);
});

test('a line count is stored with the video, and only its owner can ask for one', async () => {
    db.videos[1].analysis_summary = { car: 2 };
    const line = [0, 0.6, 1, 0.6];
    assert.equal((await call(BOB, 'POST', '/api/videos/v-alice/count', { line })).status, 404);
    assert.equal((await call(ALICE, 'POST', '/api/videos/v-alice/count', { line: [0, 0] })).status, 400);
    assert.equal((await call(ALICE, 'POST', '/api/videos/v-alice/count', { line })).status, 202);
    for (let i = 0; i < 100 && db.videos[1].analysis_summary.traffic?.status !== 'done'; i++) await sleep(50);
    assert.deepEqual([db.videos[1].analysis_summary.traffic.status, db.videos[1].analysis_summary.traffic.seconds, db.videos[1].analysis_summary.car], ['done', 10, 2]);
});
