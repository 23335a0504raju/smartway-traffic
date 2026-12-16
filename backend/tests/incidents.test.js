import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alreadyAlerted, deliveryStatus, needsAlert, totalVehicles, trafficLogRow } from '../src/modules/incidents/index.js';

test('only vehicles are counted', () => {
    const summary = { car: 3, bus: '1', person: 7, 'traffic light': 2, ACCIDENT: 1, police: 1, max_vehicles: 9 };
    assert.equal(totalVehicles(summary), 4);
});

test('accidents and fires alert', () => {
    assert.equal(needsAlert({ accident_type: 'COLLISION' }), true);
    assert.equal(needsAlert({ ACCIDENT: 1 }), true);
    assert.equal(needsAlert({ emergency: true }), true);
    assert.equal(needsAlert({ alerts: ['Fire Accident Detected'] }), true);
});

test('police, ambulance, fire trucks and calm results do not alert', () => {
    assert.equal(needsAlert({ police: 1 }), false);
    assert.equal(needsAlert({ ambulance: 1, firetruck: 1 }), false);
    assert.equal(needsAlert({ alerts: ['Fire truck visible', 'No accident detected'] }), false);
    assert.equal(needsAlert({ emergency: false, accident_type: null, car: 4 }), false);
    assert.equal(needsAlert({ accident_type: 'None' }), false);
});

test('delivery status tells the truth', () => {
    assert.equal(deliveryStatus([]), 'skipped');
    assert.equal(deliveryStatus([true, true]), 'sent');
    assert.equal(deliveryStatus([true, false]), 'partial');
    assert.equal(deliveryStatus([false, false]), 'failed');
});

test('an alert is not repeated, but a failed one can be retried', () => {
    assert.equal(alreadyAlerted([]), false);
    assert.equal(alreadyAlerted([{ delivery_status: 'failed' }, { delivery_status: 'skipped' }]), false);
    assert.equal(alreadyAlerted([{ delivery_status: 'failed' }, { delivery_status: 'partial' }]), true);
});

test('traffic log row matches what the pages read', () => {
    const row = trafficLogRow('v1', { car: 2, accident_type: 'FIRE' }, { snapshotPath: 'uploads/snapshot_ab.jpg' });
    assert.equal(row.vehicle_count, 2);
    assert.equal(row.emergency_detected, true);
    assert.equal(row.signal_status, 'red');
    assert.equal(row.detailed_analysis, null);
});
