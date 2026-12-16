import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiPause, FiPlay, FiRotateCcw } from 'react-icons/fi';
import JunctionScene from '../components/signal/JunctionScene';
import { Badge, Button, Card, Page, Panel, Segmented, inputClass } from '../components/ui';
import { apiFetch } from '../lib/api';
import {
    AXIS, FIXED_PLAN, ROADS, YELLOW, activePlan, addAccident, addAmbulance, clearAccident, compare, createSim,
    priorityAxis, setFlow, stats, websterPlan,
} from '../lib/signalSim';

const START_FLOWS = { north: 600, south: 500, east: 200, west: 150 };
const planFor = (mode, flows) => (mode === 'webster' ? websterPlan(flows) : FIXED_PLAN);
const snapshot = (sim) => ({
    ...stats(sim), time: sim.time, signal: { ...sim.signal }, priority: priorityAxis(sim),
    plan: activePlan(sim), accident: sim.accident && { ...sim.accident },
});

const SignalSimPage = () => {
    const [flows, setFlows] = useState(START_FLOWS);
    const [mode, setMode] = useState('webster');
    const [speed, setSpeed] = useState(2);
    const [running, setRunning] = useState(true);
    const [first] = useState(() => createSim({ flows: START_FLOWS, plan: websterPlan(START_FLOWS), adapt: true }));
    const simRef = useRef(first);
    const [now, setNow] = useState(() => snapshot(first));
    const [videos, setVideos] = useState([]);
    const [videoRoad, setVideoRoad] = useState('north');

    const onTick = useCallback(() => setNow(snapshot(simRef.current)), []);
    const results = useMemo(() => compare(flows), [flows]);
    const webster = websterPlan(flows);

    useEffect(() => {
        apiFetch('/api/videos')
            .then((res) => (res.ok ? res.json() : []))
            .then((list) => setVideos(list.filter((v) => v.analysis_summary?.max_vehicles > 0)))
            .catch(() => {});
    }, []);

    const restart = (nextMode = mode, nextFlows = flows) => {
        simRef.current = createSim({ flows: nextFlows, plan: planFor(nextMode, nextFlows), adapt: nextMode === 'webster' });
        onTick();
    };

    const changeFlow = (road, value) => {
        const next = { ...flows, [road]: value };
        setFlows(next);
        setFlow(simRef.current, road, value);
        simRef.current.plan = planFor(mode, next);
    };

    const changeMode = (next) => {
        setMode(next);
        restart(next);
    };

    // a rough level from the busiest frame: a clip cannot tell how many pass in an hour
    const fromVideo = (id) => {
        const video = videos.find((v) => v.id === id);
        if (video) changeFlow(videoRoad, Math.min(900, Math.max(100, Math.round(video.analysis_summary.max_vehicles * 4) * 10)));
    };

    // applies a change to the running simulation and shows it at once
    const act = (change) => {
        change(simRef.current);
        onTick();
    };

    const { signal, plan, accident } = now;
    const roadName = accident && accident.road[0].toUpperCase() + accident.road.slice(1);
    const limit = signal.stage === 'green' ? plan[signal.axis] : signal.stage === 'yellow' ? YELLOW : 2;
    const left = Math.max(0, Math.ceil(limit - signal.elapsed));
    const tone = { green: 'success', yellow: 'warning', allred: 'danger' }[signal.stage];
    const saving = results.fixed.wait - results.webster.wait;

    return (
        <Page title="Signal simulator" description="A four-way junction in 3D. Change the traffic and compare fixed timing with Webster's method.">
            <div className="grid items-start gap-3 xl:grid-cols-[1fr_340px]">
                <div className="min-w-0 space-y-3">
                    <Card className="overflow-hidden">
                        {accident && (
                            <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-line bg-danger-soft px-4 py-2 text-sm text-danger">
                                <span className="font-semibold">Accident on the {roadName} road</span>
                                <span>
                                    {mode === 'webster'
                                        ? `Lane closed. Signals re-timed to N-S ${plan.NS}s, E-W ${plan.EW}s.`
                                        : 'Lane closed. Fixed timing does not react.'}
                                    {` Clears in ${Math.max(0, Math.ceil(accident.until - now.time))}s.`}
                                </span>
                                <Button variant="secondary" size="sm" className="ml-auto" onClick={() => act(clearAccident)}>Clear now</Button>
                            </div>
                        )}
                        <div className="h-[55dvh] min-h-80">
                            <JunctionScene simRef={simRef} speed={speed} running={running} onTick={onTick} />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 border-t border-line p-3">
                            <Button variant="secondary" size="sm" icon={running ? <FiPause /> : <FiPlay />} onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Play'}</Button>
                            <Button variant="secondary" size="sm" icon={<FiRotateCcw />} onClick={() => restart()}>Restart</Button>
                            <Segmented value={speed} onChange={setSpeed} options={[1, 2, 5].map((v) => ({ value: v, label: `${v}x` }))} />
                            <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
                                {now.priority && <Badge tone="danger">Ambulance priority</Badge>}
                                <Badge tone={tone}>
                                    {signal.stage === 'allred' ? 'All red' : `${signal.axis === 'NS' ? 'North-South' : 'East-West'} ${signal.stage}`}
                                    {!now.priority && ` ${left}s`}
                                </Badge>
                            </div>
                        </div>
                    </Card>

                    <Panel title="Fixed timing against Webster" description="Average wait per vehicle over 15 simulated minutes, same arrivals for both" bodyClassName="p-0">
                        <table className="w-full text-sm">
                            <thead className="text-left text-xs text-muted">
                                <tr className="border-b border-line">
                                    <th className="px-5 py-2 font-medium">Plan</th>
                                    <th className="px-2 py-2 font-medium">Green N-S / E-W</th>
                                    <th className="px-2 py-2 font-medium">Passed</th>
                                    <th className="px-5 py-2 text-right font-medium">Average wait</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {[['Fixed', results.fixed], ["Webster", results.webster]].map(([name, r]) => (
                                    <tr key={name} className="border-b border-line last:border-0">
                                        <td className="px-5 py-2.5 font-medium">{name}</td>
                                        <td className="px-2 py-2.5">{r.plan.NS}s / {r.plan.EW}s</td>
                                        <td className="px-2 py-2.5">{r.passed}</td>
                                        <td className="px-5 py-2.5 text-right font-semibold">{r.wait.toFixed(1)}s</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <p className="border-t border-line px-5 py-3 text-sm">
                            {webster.overloaded ? 'This is more traffic than the junction can carry, so queues keep growing under any timing.'
                                : saving > 0.5 ? `Webster's timing cuts the average wait by ${saving.toFixed(1)}s (${Math.round((100 * saving) / results.fixed.wait)}%).`
                                    : saving < -0.5 ? `Fixed timing does better here, by ${(-saving).toFixed(1)}s.`
                                        : 'Both plans do about equally well with this traffic.'}
                        </p>
                    </Panel>
                </div>

                <div className="space-y-3">
                    <Panel title="On screen now">
                        <dl className="grid grid-cols-2 gap-3 text-sm">
                            <div><dt className="text-xs text-muted">Average wait</dt><dd className="text-2xl font-semibold tabular-nums">{now.wait.toFixed(1)}s</dd></div>
                            <div><dt className="text-xs text-muted">Passed</dt><dd className="text-2xl font-semibold tabular-nums">{now.passed}</dd></div>
                        </dl>
                        <p className="mt-2 text-xs text-muted">{Math.floor(now.time / 60)} min {Math.floor(now.time % 60)}s simulated</p>
                    </Panel>

                    <Panel title="Signal timing">
                        <Segmented value={mode} onChange={changeMode} options={[{ value: 'webster', label: "Webster's method" }, { value: 'fixed', label: 'Fixed 30s' }]} />
                        {mode === 'webster' && (
                            <p className="mt-3 text-xs text-muted">Cycle {webster.cycle}s. Flow ratio {webster.ratio.toFixed(2)}. Green time is split by the busiest road on each axis.</p>
                        )}
                    </Panel>

                    <Panel title="Traffic" description="Vehicles per hour on each road">
                        <div className="space-y-3">
                            {ROADS.map((road) => (
                                <label key={road} className="block">
                                    <span className="flex justify-between text-xs">
                                        <span className="font-medium capitalize">{road} <span className="font-normal text-muted">({AXIS[road] === 'NS' ? 'N-S' : 'E-W'})</span></span>
                                        <span className="tabular-nums text-muted">{flows[road]}/h, {now.queues[road]} waiting</span>
                                    </span>
                                    <input type="range" min="0" max="900" step="10" value={flows[road]} onChange={(e) => changeFlow(road, Number(e.target.value))} className="w-full accent-[var(--data)]" />
                                </label>
                            ))}
                        </div>
                        {videos.length > 0 && (
                            <div className="mt-4 border-t border-line pt-3">
                                <div className="mb-1.5 text-xs font-medium text-muted">Estimate one road from an analyzed video</div>
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                    <select className={`${inputClass} capitalize`} value={videoRoad} onChange={(e) => setVideoRoad(e.target.value)} aria-label="Road to set">
                                        {ROADS.map((road) => <option key={road} value={road}>{road}</option>)}
                                    </select>
                                    <select className={inputClass} value="" onChange={(e) => fromVideo(e.target.value)} aria-label="Video to use">
                                        <option value="">Choose a video</option>
                                        {videos.map((v) => <option key={v.id} value={v.id}>{v.filename} ({v.analysis_summary.max_vehicles} in view)</option>)}
                                    </select>
                                </div>
                            </div>
                        )}
                    </Panel>

                    <Panel title="Cause an accident" description="A crash in the junction closes that road's lane">
                        <div className="grid grid-cols-2 gap-2">
                            {ROADS.map((road) => (
                                <Button key={road} variant="secondary" size="sm" className="capitalize" disabled={Boolean(accident)}
                                    onClick={() => { act((sim) => addAccident(sim, road)); setRunning(true); }}>{road}</Button>
                            ))}
                        </div>
                    </Panel>

                    <Panel title="Send an ambulance" description="It gets a green light on its road">
                        <div className="grid grid-cols-2 gap-2">
                            {ROADS.map((road) => (
                                <Button key={road} variant="secondary" size="sm" className="capitalize" onClick={() => { addAmbulance(simRef.current, road); setRunning(true); }}>{road}</Button>
                            ))}
                        </div>
                    </Panel>
                </div>
            </div>
        </Page>
    );
};

export default SignalSimPage;
