import { Link } from 'react-router-dom';
import { Badge, Panel } from '../../shared/ui';
import { formatDateTime } from '../../shared/traffic';
import { CONTROLLERS } from '../signals';
import { accidentRecords, countedVideos } from './congestion';

const Table = ({ head, rows, empty }) => (rows.length ? (
    <div className="max-h-72 overflow-auto">
        <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">{head.map((h) => <th key={h} className="px-5 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="tabular-nums">
                {rows.map(([key, ...cells]) => (
                    <tr key={key} className="border-b border-line last:border-0">
                        {cells.map((cell, i) => <td key={head[i]} className="px-5 py-2">{cell}</td>)}
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
) : <p className="p-5 text-sm text-muted">{empty}</p>);

export const AccidentRecords = ({ logs }) => (
    <Panel title="Accident records" description="Confirmed by the video check. Severity is an AI estimate." bodyClassName="p-0">
        <Table head={['When', 'Type', 'Severity']} empty="No confirmed accidents in this period."
            rows={accidentRecords(logs).map((r) => [r.id, formatDateTime(r.at), r.type, r.severity || 'Not rated'])} />
    </Panel>
);

export const Congestion = ({ videos, capacity }) => (
    <Panel title="Congestion in counted videos" bodyClassName="p-0"
        description="Estimated: busiest direction against one lane. Light under 35%, heavy from 70%.">
        <Table head={['Video', 'Estimated per hour', 'Level', 'Data quality']} empty='Use "Count traffic" on a video to see this.'
            rows={countedVideos(videos, capacity).map((v) => [v.id, v.name, v.perHour, v.level, v.quality])} />
    </Panel>
);

export const Experiments = ({ history }) => (
    <Panel title="Simulation experiments" bodyClassName="p-0" description="Simulated: average wait in seconds. Kept in this browser."
        action={<Link to="/compare" className="text-xs font-medium underline">Run a comparison</Link>}>
        <Table head={['Run', 'Scenario', ...Object.values(CONTROLLERS).map((c) => c.label)]} empty="No comparison has been run yet."
            rows={history.flatMap((run) => run.results.map((s, i) => [
                `${run.at}-${s.id}`,
                i === 0 ? <span>{formatDateTime(run.at)} <Badge>{run.seeds} seeds, {run.phasing === 'single' ? 'one road at a time' : 'two phases'}</Badge></span> : '',
                s.label,
                ...Object.keys(CONTROLLERS).map((id) => s.results[id].wait.mean.toFixed(1)),
            ]))} />
    </Panel>
);
