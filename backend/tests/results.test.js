import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyVerdict, mergeSummary, readVerdict, totalVehicles } from '../src/modules/incidents/index.js';

process.env.SUPABASE_URL ||= 'http://unused';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'x';
process.env.AI_SHARED_SECRET ||= 'test-secret-that-is-at-least-32-characters';
process.env.FRONTEND_URL ||= 'http://app.test';
const { reportPrompt } = await import('../src/modules/reports/index.js');
const { whatsappRoute } = await import('../src/modules/alerts/index.js');

test('saving a live run replaces the vehicle counts and keeps the other measurements', () => {
    const stored = { car: 7, truck: 3, max_vehicles: 8, emergency: false };
    assert.deepEqual(mergeSummary(stored, { car: 4, max_vehicles: 5 }), { car: 4, max_vehicles: 8, emergency: false });
    assert.equal(mergeSummary(stored, {}).truck, 3, 'a run that counted nothing does not erase the upload');
    assert.equal(mergeSummary(null, { max_vehicles: 5 }).max_vehicles, 5);
    assert.equal(mergeSummary([{ car: 1 }], { bus: 1 }).bus, 1, 'old array summaries are ignored');
});

test('only road vehicles add up', () => {
    assert.equal(totalVehicles({ car: 1, motorcycle: 1, bicycle: 1, bus: 1, truck: 1, person: 9, train: 1, airplane: 1, boat: 1 }), 5);
});

test('severity comes from the AI verdict and is never invented', () => {
    const reply = (more) => readVerdict(JSON.stringify({ accident: true, type: 'fire', confidence: 0.9, reason: 'r', ...more }));
    assert.equal(reply({ severity: 'critical' }).severity, 'CRITICAL');
    assert.equal(reply({ severity: 'huge' }).severity, undefined);
    assert.equal(applyVerdict({ severity: 'LOW' }, reply({})).severity, undefined, 'what the browser sent is dropped');
    assert.equal(applyVerdict({}, reply({ severity: 'medium' })).severity, 'MEDIUM');
});

test('a report without a picture is not asked to describe one', () => {
    assert.match(reportPrompt({}, true), /snapshot from the video is attached[\s\S]*what is visible/);
    const blind = reportPrompt({}, false);
    assert.match(blind, /No picture is attached/);
    assert.doesNotMatch(blind, /what is visible|infrastructure/);
});

test('WhatsApp is only sent to a configured destination', () => {
    const env = { TWILIO_SID: 's', TWILIO_AUTH_TOKEN: 't', TWILIO_PHONE_NUMBER: '+100', ALERT_DESTINATION_PHONE: 'whatsapp:+200' };
    assert.deepEqual(whatsappRoute(env), { from: 'whatsapp:+100', to: 'whatsapp:+200' });
    for (const change of [{ ALERT_DESTINATION_PHONE: '' }, { ALERT_DESTINATION_PHONE: '+100' }, { TWILIO_PHONE_NUMBER: '' }, { TWILIO_SID: '' }]) {
        assert.equal(whatsappRoute({ ...env, ...change }), null);
    }
});

test('the browser cannot write its own traffic measurement', () => {
    const merged = mergeSummary({ traffic: { status: 'done' } }, { car: 1, traffic: { status: 'forged' } });
    assert.deepEqual(merged.traffic, { status: 'done' });
});

test('a counting line needs four positions inside the picture and some length', async () => {
    const { validLine } = await import('../src/modules/traffic/index.js');
    assert.equal(validLine([0, 0.6, 1, 0.6]), true);
    for (const bad of [null, [0, 0, 1], [0, 0, 2, 0], ['0', 0, 1, 0], [0.5, 0.5, 0.52, 0.5]]) assert.equal(validLine(bad), false);
});
