// Scores the vision check on the frames `ai_engine/evaluate.py` wrote.
// It sends those frames to Gemini, so it needs GEMINI_API_KEY.
//   node evaluate.js <frames folder> <labels.csv>
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { makeVerifier } from './src/modules/incidents/index.js';

dotenv.config({ quiet: true });
const [folder, labels] = process.argv.slice(2);
const verify = makeVerifier(process.env);
const count = { found: 0, missed: 0, falseAlarm: 0, quiet: 0, review: 0 };

for (const line of fs.readFileSync(labels, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [name, label] = line.split(',').map((s) => s.trim());
    const frames = fs.readdirSync(path.join(folder, name)).sort()
        .map((f) => fs.readFileSync(path.join(folder, name, f)).toString('base64'));
    const verdict = await verify(frames);
    const accident = label === 'accident';
    if (verdict.status === 'unavailable') count.review++;
    else if (verdict.status === 'confirmed') count[accident ? 'found' : 'falseAlarm']++;
    else count[accident ? 'missed' : 'quiet']++;
    console.log(name.slice(0, 12).padEnd(12), label.padEnd(8), verdict.status.padEnd(11), verdict.type || '', verdict.severity || '', `(${frames.length} frames) ${verdict.reason}`);
}

const percent = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
console.log(`\n${count.found} found, ${count.missed} missed, ${count.falseAlarm} false alarms, ${count.quiet} correctly quiet, ${count.review} need review`);
console.log(`precision ${percent(count.found, count.found + count.falseAlarm)}, recall ${percent(count.found, count.found + count.missed)} (videos needing review are left out)`);
