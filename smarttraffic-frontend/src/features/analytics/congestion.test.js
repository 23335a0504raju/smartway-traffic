import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accidentRecords, congestionLevel, countedVideos } from './congestion.js';

test('congestion is the share of what one lane can take', () => {
    assert.deepEqual([200, 900, 1600].map((n) => congestionLevel(n, 1700)), ['Light', 'Moderate', 'Heavy']);
});

test('only confirmed accidents are recorded, once per video', () => {
    const log = (video_id, status) => ({ video_id, created_at: '2026-12-01', analysis_data: { verification: { status }, accident_type: 'COLLISION' } });
    const records = accidentRecords([log('a', 'confirmed'), log('a', 'confirmed'), log('b', 'unavailable'), log('c', 'clear')]);
    assert.deepEqual(records.map((r) => r.id), ['a']);
});

test('a counted video is described by its busiest direction', () => {
    const d = (total, per_hour) => ({ total, quality: 'low', estimate: { per_hour } });
    const [video] = countedVideos([
        { id: 'v', filename: 'a.mp4', analysis_summary: { traffic: { status: 'done', seconds: 20, directions: { up: d(2, 360), down: d(9, 1620) } } } },
        { id: 'w', filename: 'b.mp4', analysis_summary: {} },
    ], 1700);
    assert.deepEqual([video.total, video.level], [9, 'Heavy']);
});
