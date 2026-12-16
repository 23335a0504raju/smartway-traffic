import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyVerdict, needsAlert } from '../src/modules/incidents/index.js';
import { makeVerifier, readVerdict } from '../src/modules/incidents/index.js';

const reply = (data) => ({ response: { text: () => JSON.stringify(data) } });
const busy = Object.assign(new Error('busy'), { status: 503 });
const yes = { accident: true, type: 'rollover', confidence: 0.9, frame: 2, reason: 'Car on its roof.' };

test('a verdict is only taken from a well formed, confident answer', () => {
    assert.deepEqual(readVerdict(JSON.stringify(yes)),
        { status: 'confirmed', type: 'ROLLOVER', confidence: 0.9, reason: 'Car on its roof.', frame: 1 });
    assert.equal(readVerdict(JSON.stringify({ accident: false, confidence: 1 })).status, 'clear');
    for (const bad of ['not json', '{}', '{"accident":"yes","confidence":1}', '{"accident":true,"confidence":7}']) {
        assert.equal(readVerdict(bad).status, 'unavailable', bad);
    }
    assert.equal(readVerdict(JSON.stringify({ ...yes, confidence: 0.3 })).status, 'unavailable');
});

test('a busy service is retried, then the video needs review', async () => {
    let calls = 0;
    const flaky = { generateContent: async () => { if (++calls < 3) throw busy; return reply(yes); } };
    assert.equal((await makeVerifier({}, { model: flaky, delays: [1, 1] })(['a'])).status, 'confirmed');
    const down = { generateContent: async () => { throw busy; } };
    assert.equal((await makeVerifier({}, { model: down, delays: [1, 1] })(['a'])).status, 'unavailable');
    assert.equal((await makeVerifier({})(['a'])).status, 'unavailable');
});

test('the verdict overrules the motion rules', () => {
    const rules = { car: 2, accident_type: 'FIRE', ACCIDENT: 1, emergency: true, alerts: ['Fire Accident Detected'] };
    for (const status of ['clear', 'unavailable']) {
        assert.equal(needsAlert(applyVerdict(rules, { status })), false, status);
    }
    const confirmed = applyVerdict({ car: 2 }, { status: 'confirmed', type: 'ROLLOVER' });
    assert.equal(needsAlert(confirmed), true);
    assert.equal(confirmed.accident_type, 'ROLLOVER');
});
