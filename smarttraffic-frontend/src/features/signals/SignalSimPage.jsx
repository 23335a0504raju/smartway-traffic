import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiPause, FiPlay, FiRotateCcw } from 'react-icons/fi';
import JunctionScene from './scene/JunctionScene';
import VideoSource from './VideoSource';
import JunctionStatus from './JunctionStatus';
import { Badge, Button, Card, Page, Panel, Segmented } from '../../shared/ui';
import { apiError, apiFetch } from '../../shared/api';
import { useAuth } from '../auth';
import {
    ACCIDENT_SECONDS, ALL_RED, CONTROLLERS, PHASINGS, ROADS, YELLOW, activePlan, addAccident, addAmbulance, ambulances, clearAccident, compare, createSim, lightFor, observe,
    phaseOf, priorityPhase, setFlow, setMix, stats, websterPlan,
} from './sim/signalSim';
import { MAX_GREEN, MAX_WAIT, MIN_GREEN } from './controllers';
import { MAX_FLOW, loadScenario, roadFlows, roadMixes, saveScenario } from './sim/scenario';

const START_FLOWS = { north: 400, south: 350, east: 250, west: 200 };
const PHASE_NAMES = { NS: 'North-South', EW: 'East-West', north: 'North', south: 'South', east: 'East', west: 'West' };
const greens = (phasing, plan) => (plan ? phasing.phases.map((phase) => `${plan[phase]}s`).join(' / ') : 'As needed');
const CLOSURES = [{ value: 30, label: '30s' }, { value: ACCIDENT_SECONDS, label: `${ACCIDENT_SECONDS}s` }, { value: Infinity, label: 'Until cleared' }];
const AMBULANCE_STATE = { queued: 'held in the queue', approaching: 'approaching', crossing: 'crossing the junction' };
const snapshot = (sim) => ({
    ...stats(sim), time: sim.time, signal: { ...sim.signal }, priority: priorityPhase(sim),
    plan: activePlan(sim), accident: sim.accident && { ...sim.accident },
    ambulances: ambulances(sim), ambulancesThrough: sim.ambulanceDelays,
    roads: observe(sim).roads,
    lights: Object.fromEntries(ROADS.map((road) => [road, lightFor(sim, road)])),
    types: Object.fromEntries(ROADS.map((road) => {
        const counts = {};
        for (const v of [...sim.lanes[road].vehicles, ...sim.lanes[road].waiting]) counts[v.type] = (counts[v.type] || 0) + 1;
        return [road, counts];
    })),
});

/** A new simulation of the scenario: road traffic, vehicle mix and any closed road. */
const buildSim = (mode, phasingId, flows, scenario) => {
    const sim = createSim({ flows, controller: mode, phasing: phasingId, mixes: roadMixes(scenario.roads) });
    if (scenario.blocked) addAccident(sim, scenario.blocked.road, Infinity);
    return sim;
};

const SignalSimPage = () => {
    const { user } = useAuth();
    const [params] = useSearchParams();
    const [scenario, setScenario] = useState(() => loadScenario(window.localStorage, user?.email));
    const [flows, setFlows] = useState(() => roadFlows(START_FLOWS, scenario.roads));
    const [mode, setMode] = useState('webster');
    const [speed, setSpeed] = useState(2);
    const [phasingId, setPhasingId] = useState('single');
    const [closure, setClosure] = useState(ACCIDENT_SECONDS);
    const [running, setRunning] = useState(true);
    const [first] = useState(() => buildSim('webster', 'single', flows, scenario));
    const simRef = useRef(first);
    const [now, setNow] = useState(() => snapshot(first));
    const [videos, setVideos] = useState(null);
    const [videoError, setVideoError] = useState(null);

    const onTick = useCallback(() => setNow(snapshot(simRef.current)), []);
    const results = useMemo(
        () => compare(flows, 1, 900, { mixes: roadMixes(scenario.roads), blocked: scenario.blocked?.road, phasing: phasingId }),
        [flows, scenario, phasingId],
    );
    // a closed road asks for no green
    const closed = now.accident?.road;
    const phasing = PHASINGS[phasingId];
    const webster = websterPlan(flows, phasing, closed);

    useEffect(() => {
        apiFetch('/api/videos')
            .then(async (res) => {
                if (!res.ok) throw new Error(await apiError(res, 'Could not load your videos'));
                setVideos(await res.json());
            })
            .catch((err) => setVideoError(err.message));
    }, []);

    useEffect(() => {
        saveScenario(window.localStorage, user?.email, scenario);
    }, [scenario, user?.email]);

    const restart = (nextMode = mode, nextFlows = flows, nextScenario = scenario, nextPhasing = phasingId) => {
        simRef.current = buildSim(nextMode, nextPhasing, nextFlows, nextScenario);
        onTick();
    };

    const changeFlow = (road, value) => {
        const next = { ...flows, [road]: value };
        setFlows(next);
        setFlow(simRef.current, road, value);
        setMix(simRef.current, road, null);
        // a value set by hand is no longer what the video measured
        if (scenario.roads[road]) {
            const roads = { ...scenario.roads };
            delete roads[road];
            setScenario({ ...scenario, roads });
        }
    };

    const changeMode = (next) => {
        setMode(next);
        restart(next);
    };

    const changePhasing = (next) => {
        setPhasingId(next);
        restart(mode, flows, scenario, next);
    };

    const applyVideo = ({ road, data, blocked }) => {
        const next = {
            roads: data ? { ...scenario.roads, [road]: data } : scenario.roads,
            blocked: blocked || scenario.blocked,
        };
        const nextFlows = data ? { ...flows, [road]: data.flow } : flows;
        setScenario(next);
        setFlows(nextFlows);
        restart(mode, nextFlows, next);
        setRunning(true);
    };

    // applies a change to the running simulation and shows it at once
    const act = (change) => {
        change(simRef.current);
        onTick();
    };

    const clearRoad = () => {
        act(clearAccident);
        if (scenario.blocked) setScenario({ ...scenario, blocked: null });
    };

    const { signal, plan, accident } = now;
    const roadName = accident && accident.road[0].toUpperCase() + accident.road.slice(1);
    // a queue-based green has no set length, so show how long it has lasted
    const limit = signal.stage === 'green' ? plan?.[signal.phase] : signal.stage === 'yellow' ? YELLOW : ALL_RED;
    const clock = limit === undefined ? `${Math.floor(signal.elapsed)}s so far` : `${Math.max(0, Math.ceil(limit - signal.elapsed))}s`;
    const tone = { green: 'success', yellow: 'warning', allred: 'danger' }[signal.stage];
    const [best, ...others] = Object.keys(results).sort((a, b) => results[a].wait - results[b].wait);
    const lead = results[others[0]].wait - results[best].wait;
    const gain = Math.round((100 * (results.fixed.wait - results[best].wait)) / results.fixed.wait);

    return (
        <Page title="Signal simulator" description="A four-way junction in 3D. Change the traffic and compare three ways of controlling the signals.">
            <div className="grid items-start gap-3 xl:grid-cols-[1fr_340px]">
                <div className="min-w-0 space-y-3">
                    <Card className="overflow-hidden">
                        {accident && (
                            <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-line bg-danger-soft px-4 py-2 text-sm text-danger">
                                <span className="font-semibold">Accident on the {roadName} road</span>
                                <span>
                                    {mode === 'webster' && `Lane closed. Signals re-timed to ${phasing.phases.map((phase) => `${PHASE_NAMES[phase]} ${plan[phase]}s`).join(', ')}.`}
                                    {mode === 'fixed' && 'Lane closed. Fixed timing does not react.'}
                                    {mode === 'queue' && 'Lane closed. Its vehicles no longer count as demand.'}
                                    {Number.isFinite(accident.until) ? ` Clears in ${Math.max(0, Math.ceil(accident.until - now.time))}s.` : ` Closed until you clear it${scenario.blocked ? ` (from ${scenario.blocked.name})` : ''}.`}
                                </span>
                                <Button variant="secondary" size="sm" className="ml-auto" onClick={clearRoad}>Road is clear</Button>
                            </div>
                        )}
                        <div className="h-[72dvh] min-h-[26rem]">
                            <JunctionScene simRef={simRef} speed={speed} running={running} onTick={onTick} />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 border-t border-line p-3">
                            <Button variant="secondary" size="sm" icon={running ? <FiPause /> : <FiPlay />} onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Play'}</Button>
                            <Button variant="secondary" size="sm" icon={<FiRotateCcw />} onClick={() => restart()}>Restart</Button>
                            <Segmented value={speed} onChange={setSpeed} options={[1, 2, 5].map((v) => ({ value: v, label: `${v}x` }))} />
                            <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
                                {now.priority && <Badge tone="danger">Ambulance priority</Badge>}
                                <Badge tone={tone}>
                                    {signal.stage === 'allred' ? 'All red' : `${PHASE_NAMES[signal.phase]} ${signal.stage}`}
                                    {!now.priority && ` ${clock}`}
                                </Badge>
                            </div>
                        </div>
                    </Card>

                    <JunctionStatus roads={now.roads} lights={now.lights} types={now.types} closed={accident?.road} />

                    <Panel title="The three controllers compared" description={`Simulated. Average wait per vehicle over 15 minutes, same arrivals for all${scenario.blocked ? `, ${scenario.blocked.road} road closed throughout and its stuck vehicles included` : ''}`} bodyClassName="p-0">
                        <table className="w-full text-sm">
                            <thead className="text-left text-xs text-muted">
                                <tr className="border-b border-line">
                                    <th className="px-5 py-2 font-medium">Controller</th>
                                    <th className="px-2 py-2 font-medium">Green: {phasing.phases.map((phase) => (phase.length > 2 ? phase[0].toUpperCase() : phase)).join(' / ')}</th>
                                    <th className="px-2 py-2 font-medium">Passed</th>
                                    <th className="px-5 py-2 text-right font-medium">Average wait</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {Object.entries(results).map(([id, r]) => (
                                    <tr key={id} className="border-b border-line last:border-0">
                                        <td className="px-5 py-2.5 font-medium">{CONTROLLERS[id].label}</td>
                                        <td className="px-2 py-2.5">{greens(phasing, r.plan)}</td>
                                        <td className="px-2 py-2.5">{r.passed}</td>
                                        <td className="px-5 py-2.5 text-right font-semibold">{r.wait.toFixed(1)}s</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <p className="border-t border-line px-5 py-3 text-sm">
                            {webster.overloaded ? 'This is more traffic than the junction can carry, so queues keep growing under any timing.'
                                : lead <= 0.5 ? `${CONTROLLERS[best].label} and ${CONTROLLERS[others[0]].label} do about equally well with this traffic.`
                                    : `${CONTROLLERS[best].label} waits least in this run${best !== 'fixed' && gain > 0 ? `, ${gain}% less than fixed time` : ''}.`}
                            {' '}One run of one traffic pattern is not proof that a controller is better; see <Link to="/compare" className="underline">Compare controllers</Link>.
                        </p>
                    </Panel>
                </div>

                <div className="space-y-3">
                    <Panel title="On screen now" description={`Simulated. Control: ${CONTROLLERS[mode].label}`}>
                        <dl className="grid grid-cols-2 gap-3 text-sm">
                            <div><dt className="text-xs text-muted">Average wait</dt><dd className="text-2xl font-semibold tabular-nums">{now.wait.toFixed(1)}s</dd></div>
                            <div><dt className="text-xs text-muted">Passed</dt><dd className="text-2xl font-semibold tabular-nums">{now.passed}</dd></div>
                        </dl>
                        <p className="mt-2 text-xs text-muted">{Math.floor(now.time / 60)} min {Math.floor(now.time % 60)}s simulated</p>
                    </Panel>

                    <Panel title="Signal phases">
                        <Segmented value={phasingId} onChange={changePhasing} options={Object.values(PHASINGS).map((p) => ({ value: p.id, label: p.label }))} />
                        <p className="mt-3 text-xs text-muted">
                            {phasing.turns ? 'Each road gets the green in turn and may go left, straight or right.' : 'North and South move together, then East and West. Straight through only.'}
                        </p>
                    </Panel>

                    <Panel title="Signal timing">
                        <Segmented value={mode} onChange={changeMode} options={[{ value: 'webster', label: 'Webster' }, { value: 'queue', label: 'Queue-based' }, { value: 'fixed', label: `Fixed ${phasing.fixedPlan[phasing.phases[0]]}s` }]} />
                        {mode === 'webster' && (
                            <p className="mt-3 text-xs text-muted">Cycle {webster.cycle}s. Flow ratio {webster.ratio.toFixed(2)}. Green time is split by the busiest road in each phase.</p>
                        )}
                        {mode === 'queue' && (
                            <p className="mt-3 text-xs text-muted">Watches queues, arrivals and waiting times. Green lasts {MIN_GREEN} to {MAX_GREEN}s while others wait, and anyone standing {MAX_WAIT}s is served next.</p>
                        )}
                    </Panel>

                    <Panel title="Traffic" description="Vehicles per hour on each road">
                        <div className="space-y-3">
                            {ROADS.map((road) => (
                                <label key={road} className="block">
                                    <span className="flex justify-between text-xs">
                                        <span className="font-medium capitalize">{road}{!phasing.turns && <span className="font-normal text-muted"> ({PHASE_NAMES[phaseOf(phasing, road)]})</span>}</span>
                                        <span className="tabular-nums text-muted">{flows[road]}/h, {now.queues[road]} waiting{accident?.road === road && ', road closed'}</span>
                                    </span>
                                    <input type="range" min="0" max={MAX_FLOW} step="10" value={flows[road]} onChange={(e) => changeFlow(road, Number(e.target.value))} className="w-full accent-[var(--data)]" />
                                    {scenario.roads[road] && (
                                        <span className="block truncate text-xs text-muted">
                                            Estimated from {scenario.roads[road].source.name} ({scenario.roads[road].source.quality} data quality)
                                        </span>
                                    )}
                                </label>
                            ))}
                        </div>
                    </Panel>

                    <VideoSource videos={videos} error={videoError} initialVideo={params.get('video')} onApply={applyVideo} />

                    <Panel title="Cause an accident" description="A crash in the junction closes that road's lane">
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                            Closed for <Segmented value={closure} onChange={setClosure} options={CLOSURES} />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {ROADS.map((road) => (
                                <Button key={road} variant="secondary" size="sm" className="capitalize" disabled={Boolean(accident)}
                                    onClick={() => { act((sim) => addAccident(sim, road, closure)); setRunning(true); }}>{road}</Button>
                            ))}
                        </div>
                    </Panel>

                    <Panel title="Send an ambulance" description="It gets the green as soon as it is safe">
                        <div className="grid grid-cols-2 gap-2">
                            {ROADS.map((road) => (
                                <Button key={road} variant="secondary" size="sm" className="capitalize" onClick={() => { act((sim) => addAmbulance(sim, road)); setRunning(true); }}>{road}</Button>
                            ))}
                        </div>
                        {now.ambulances.length > 0 && (
                            <ul className="mt-3 space-y-1 text-xs" aria-live="polite">
                                {now.ambulances.map((a) => (
                                    <li key={a.id}>
                                        <span className="font-medium capitalize">{a.road}</span>: {a.stuck ? 'stuck behind the accident' : AMBULANCE_STATE[a.state]}
                                        {a.state === 'approaching' && `, ${Math.round(a.toLine)} m from the line`}, {Math.floor(a.for)}s so far
                                    </li>
                                ))}
                            </ul>
                        )}
                        {now.ambulancesThrough.length > 0 && (
                            <p className="mt-2 text-xs text-muted">
                                {now.ambulancesThrough.length} got through, delayed {(now.ambulancesThrough.reduce((a, b) => a + b, 0) / now.ambulancesThrough.length).toFixed(1)}s on average.
                            </p>
                        )}
                    </Panel>
                </div>
            </div>
        </Page>
    );
};

export default SignalSimPage;
