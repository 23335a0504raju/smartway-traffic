import { useEffect, useRef, useState } from 'react';
import { FiPlay } from 'react-icons/fi';
import MetricBars from './MetricBars';
import { addToHistory, loadHistory } from './benchmark/history';
import { DURATION, METRICS, SCENARIOS } from './benchmark/run';
import { CONTROLLERS, PHASINGS } from './controllers';
import { Badge, Button, Card, EmptyState, ErrorState, Page, Panel, Segmented, inputClass } from '../../shared/ui';
import { useAuth } from '../auth';
import { formatDateTime } from '../../shared/traffic';

const SEEDS = [5, 10, 30];

const ResultTable = ({ scenario }) => (
    <div className="overflow-x-auto">
        <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                    <th className="px-5 py-2 font-medium">Measure</th>
                    {Object.values(CONTROLLERS).map((c) => <th key={c.id} className="px-3 py-2 font-medium">{c.label}</th>)}
                </tr>
            </thead>
            <tbody className="tabular-nums">
                {METRICS.filter((m) => scenario.results.fixed[m.id]).map((m) => (
                    <tr key={m.id} className="border-b border-line align-top last:border-0">
                        <td className="px-5 py-2">{m.label}{m.unit && <span className="text-muted"> ({m.unit})</span>}</td>
                        {Object.keys(CONTROLLERS).map((id) => {
                            const value = scenario.results[id][m.id];
                            return (
                                <td key={id} className="px-3 py-2">
                                    {value ? `${value.mean.toFixed(1)} ± ${value.sd.toFixed(1)}` : 'n/a'}
                                    {id !== 'fixed' && value && value.change !== null && (
                                        <span className="block text-xs text-muted">{value.change > 0 ? '+' : ''}{value.change.toFixed(0)}% vs fixed</span>
                                    )}
                                </td>
                            );
                        })}
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);

const ComparePage = () => {
    const { user } = useAuth();
    const [history, setHistory] = useState(() => loadHistory(window.localStorage, user?.email));
    const [seeds, setSeeds] = useState(10);
    const [phasing, setPhasing] = useState('single');
    const [progress, setProgress] = useState(null); // null when not running
    const [error, setError] = useState(null);
    const [chosen, setChosen] = useState('normal');
    const [view, setView] = useState('charts');
    const worker = useRef(null);
    useEffect(() => () => worker.current?.terminate(), []);

    const run = () => {
        setError(null);
        setProgress(0);
        worker.current = new Worker(new URL('./benchmark/worker.js', import.meta.url), { type: 'module' });
        worker.current.onmessage = ({ data }) => {
            if (data.progress !== undefined) return setProgress(data.progress);
            setHistory(addToHistory(window.localStorage, user?.email, { at: new Date().toISOString(), seeds, phasing, results: data.results }));
            setProgress(null);
            worker.current.terminate();
        };
        worker.current.onerror = () => {
            setError('The comparison stopped unexpectedly. Try again.');
            setProgress(null);
            worker.current.terminate();
        };
        worker.current.postMessage({ seeds, phasing });
    };

    const latest = history[0];
    // runs saved before there was a choice used two phases
    const ranWith = PHASINGS[latest?.phasing || 'paired'];
    const scenario = latest?.results.find((s) => s.id === chosen) || latest?.results[0];
    const running = progress !== null;

    return (
        <Page title="Compare controllers" description="Fixed time, Webster's method and the queue-based controller on identical traffic."
            actions={<div className="flex flex-wrap items-center gap-2">
                <Segmented value={phasing} onChange={setPhasing} options={Object.values(PHASINGS).map((p) => ({ value: p.id, label: p.label }))} />
                <Segmented value={seeds} onChange={setSeeds} options={SEEDS.map((n) => ({ value: n, label: `${n} seeds` }))} />
                <Button icon={<FiPlay />} loading={running} onClick={run}>{running ? `Running ${Math.round(progress * 100)}%` : 'Run comparison'}</Button>
            </div>}>
            {error && <Card><ErrorState message={error} onRetry={run} /></Card>}
            {!latest ? (
                <Card><EmptyState title={running ? 'Simulating...' : 'No comparison yet'}>
                    Runs {SCENARIOS.length} scenarios of {DURATION / 60} simulated minutes each, in your browser.
                </EmptyState></Card>
            ) : (
                <>
                    <p className="mb-3 text-sm text-muted">
                        <Badge>Simulated</Badge> Run on {formatDateTime(latest.at)} with {latest.seeds} seeds, {ranWith.label.toLowerCase()}. Values are averages across seeds;
                        hover a bar for the spread. These describe this model, not a real road.
                    </p>
                    <Panel title="Scenario"
                        action={<Segmented value={view} onChange={setView} options={[{ value: 'charts', label: 'Charts' }, { value: 'table', label: 'Table' }]} />}
                        bodyClassName={view === 'table' ? 'p-0' : 'p-5'}>
                        <div className={view === 'table' ? 'p-5 pb-3' : 'mb-4'}>
                            <select className={`${inputClass} max-w-sm`} value={scenario.id} onChange={(e) => setChosen(e.target.value)} aria-label="Scenario">
                                {latest.results.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                            </select>
                        </div>
                        {view === 'table' ? <ResultTable scenario={scenario} /> : (
                            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                                {METRICS.filter((m) => scenario.results.fixed[m.id]).map((m) => (
                                    <MetricBars key={m.id} metric={m} results={scenario.results} controllers={CONTROLLERS} />
                                ))}
                            </div>
                        )}
                    </Panel>
                    <p className="mt-3 text-xs text-muted">
                        One lane per road, {ranWith.turns ? 'a fifth of vehicles turning left and a fifth right, 60% of the usual traffic,' : 'straight-through traffic,'} and controllers that see every vehicle. Webster is planned from the
                        demand at the start and is not told about a surge. Travel time covers only vehicles that got through.
                    </p>
                </>
            )}
        </Page>
    );
};

export default ComparePage;
