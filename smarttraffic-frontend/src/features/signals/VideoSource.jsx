import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Panel, inputClass } from '../../shared/ui';
import { ROADS } from './sim/signalSim';
import { MAX_FLOW, confirmedAccident, measurementsOf, roadFromMeasurement } from './sim/scenario';

const HEADINGS = { down: 'Moving down', up: 'Moving up', left: 'Moving left', right: 'Moving right' };
const TONES = { good: 'success', fair: 'warning', low: 'danger' };
const usable = (video) => measurementsOf(video).length > 0 || confirmedAccident(video);

/** Pick a counted video, one of its directions and a road, and load it into the simulator. */
const VideoSource = ({ videos, error, initialVideo, onApply }) => {
    const [chosen, setChosen] = useState(initialVideo || '');
    const [direction, setDirection] = useState('');
    const [road, setRoad] = useState('north');
    const [block, setBlock] = useState(false);

    const options = (videos || []).filter(usable);
    const video = options.find((v) => v.id === chosen);
    const measurements = measurementsOf(video);
    const m = measurements.find((x) => x.direction === direction) || measurements[0];
    const accident = confirmedAccident(video);

    const choose = (id) => {
        setChosen(id);
        setDirection('');
        setBlock(false); // closing a road is decided per video
    };

    const apply = () => {
        onApply({ road, data: m ? roadFromMeasurement(video, m) : null, blocked: accident && block ? { road, name: video.filename } : null });
        setBlock(false);
    };

    return (
        <Panel title="Traffic from a video" description="A scenario built from recorded footage, not live control">
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            {!error && videos === null && <p className="text-xs text-muted">Loading videos...</p>}
            {videos && !options.length && (
                <p className="text-xs text-muted">No video has been counted yet. Use &quot;Count traffic&quot; on the <Link to="/analysis" className="underline">Videos page</Link>.</p>
            )}
            {options.length > 0 && (
                <div className="space-y-2">
                    <select className={inputClass} value={video ? chosen : ''} onChange={(e) => choose(e.target.value)} aria-label="Video to use">
                        <option value="">Choose a video</option>
                        {options.map((v) => <option key={v.id} value={v.id}>{v.filename}</option>)}
                    </select>
                    {video && (
                        <>
                            <div className="grid grid-cols-2 gap-2">
                                <label className="text-xs text-muted">Direction in video
                                    <select className={`${inputClass} mt-1`} disabled={!m} value={m?.direction || ''} onChange={(e) => setDirection(e.target.value)}>
                                        {measurements.map((x) => <option key={x.direction} value={x.direction}>{HEADINGS[x.direction]}</option>)}
                                        {!m && <option value="">Not counted</option>}
                                    </select>
                                </label>
                                <label className="text-xs text-muted">Simulator road
                                    <select className={`${inputClass} mt-1 capitalize`} value={road} onChange={(e) => setRoad(e.target.value)}>
                                        {ROADS.map((r) => <option key={r} value={r}>{r}</option>)}
                                    </select>
                                </label>
                            </div>
                            {m && (
                                <div className="space-y-1 rounded-lg border border-line p-3 text-xs">
                                    <p><Badge>Video-derived</Badge> {m.total} vehicles in {m.seconds}s: {Object.entries(m.classes).map(([type, n]) => `${n} ${type}`).join(', ')}</p>
                                    <p><Badge>Estimated</Badge> {m.perHour} per hour (likely {m.low} to {m.high})</p>
                                    <p><Badge tone={TONES[m.quality]}>{m.quality} data quality</Badge></p>
                                    {m.quality === 'low' && <p className="text-muted">Too short or too few vehicles to trust the hourly rate. Try other values before drawing conclusions.</p>}
                                    {m.perHour > MAX_FLOW && <p className="text-muted">Capped at {MAX_FLOW} per hour, the most one lane can take here.</p>}
                                </div>
                            )}
                            {accident && (
                                <label className="flex gap-2 rounded-lg bg-danger-soft p-3 text-xs text-danger">
                                    <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} />
                                    <span>The video check confirmed an accident ({accident.type.toLowerCase()}{accident.severity && `, ${accident.severity.toLowerCase()} severity`}). I have checked the video: simulate the <span className="capitalize">{road}</span> road as blocked until I clear it.</span>
                                </label>
                            )}
                            <Button size="sm" disabled={!m && !(accident && block)} onClick={apply}>Use in simulator</Button>
                        </>
                    )}
                </div>
            )}
        </Panel>
    );
};

export default VideoSource;
