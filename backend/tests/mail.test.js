import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { makeMailer } from '../src/shared/mail.js';

test('with a relay set, mail and attachments go over HTTPS with the secret', async () => {
    let seen;
    let status = 200;
    const relay = http.createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
            seen = { secret: req.headers['x-mail-secret'], ...JSON.parse(body) };
            res.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close' });
            res.end(JSON.stringify(status === 200 ? { sent: true } : { error: 'Wrong secret' }));
        });
    });
    await new Promise((resolve) => relay.listen(0, '127.0.0.1', resolve));
    const file = path.join(os.tmpdir(), 'smartway-mail-test.txt');
    fs.writeFileSync(file, 'picture');
    try {
        const mailer = makeMailer({ MAIL_RELAY_URL: `http://127.0.0.1:${relay.address().port}`, MAIL_RELAY_SECRET: 'shh' });
        assert.equal(mailer.configured, true);
        await mailer.send({ to: 'a@example.com', subject: 's', attachments: [{ filename: 'f', cid: 'c', path: file }] });
        assert.equal(seen.secret, 'shh');
        assert.equal(seen.to, 'a@example.com');
        assert.deepEqual(seen.attachments, [{ filename: 'f', cid: 'c', content: Buffer.from('picture').toString('base64') }]);

        status = 401;
        await assert.rejects(mailer.send({ subject: 's' }), /401: Wrong secret/);
    } finally {
        relay.close();
        fs.rmSync(file, { force: true });
    }
});

test('without any settings, sending says why', async () => {
    const mailer = makeMailer({});
    assert.equal(mailer.configured, false);
    await assert.rejects(mailer.send({ subject: 's' }), /not set/);
});
