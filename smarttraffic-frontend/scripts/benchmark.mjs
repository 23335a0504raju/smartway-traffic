// npm run benchmark [seeds] : writes the controller comparison to docs/benchmark.md.
import { writeFileSync } from 'node:fs';
import { CONTROLLERS, PHASINGS } from '../src/features/signals/sim/signalSim.js';
import { DEFAULT_SEEDS, DURATION, METRICS, benchmark } from '../src/features/signals/benchmark/run.js';

const seeds = Number(process.argv[2]) || DEFAULT_SEEDS;
const ids = Object.keys(CONTROLLERS);

const cell = (value, id) => {
    if (!value) return 'n/a';
    const change = id === 'fixed' || value.change === null ? '' : ` (${value.change > 0 ? '+' : ''}${value.change.toFixed(0)}%)`;
    return `${value.mean.toFixed(1)} ± ${value.sd.toFixed(1)}${change}`;
};

const section = (phasing) => benchmark({ seeds, phasing }).map((scenario) => {
    const metrics = METRICS.filter((m) => scenario.results.fixed[m.id]);
    return [
        `### ${scenario.label}`, '',
        `| Measure | ${ids.map((id) => CONTROLLERS[id].label).join(' | ')} |`,
        `|---|${ids.map(() => '---').join('|')}|`,
        ...metrics.map((m) => `| ${m.label}${m.unit ? ` (${m.unit})` : ''} | ${ids.map((id) => cell(scenario.results[id][m.id], id)).join(' | ')} |`),
        '',
    ].join('\n');
}).join('\n');
const tables = Object.values(PHASINGS).map((p) => `## ${p.label}\n\n${section(p.id)}`);

const text = `# Signal controller benchmark

Produced by \`npm run benchmark\` in \`smarttraffic-frontend\`. ${seeds} seeds per scenario, ${DURATION} simulated
seconds each. Cells are mean ± standard deviation across seeds; percentages are the change from fixed time.

**These are results of this simulator, not measurements of a road.** One junction, one lane per approach, and controllers that see every vehicle perfectly.

* **One road at a time:** 20% of vehicles turn left and 20% right, and traffic is 60% of the two-phase level
  because this junction carries less. Do not compare numbers across the two sections.
* **Opposite roads together:** straight-through traffic only.
* Webster is given the hourly demand set at the start. It is not told about a sudden surge.
* Average wait includes vehicles still queued at the end; travel time covers only vehicles that got through.
* Runs start with an empty junction.

${tables.join('\n')}`;

writeFileSync(new URL('../../docs/benchmark.md', import.meta.url), text);
console.log(text);
