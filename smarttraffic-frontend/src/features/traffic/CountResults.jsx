import { Link } from 'react-router-dom';
import { Badge } from '../../shared/ui';

const HEADINGS = { down: 'Moving down the picture', up: 'Moving up the picture', left: 'Moving left', right: 'Moving right' };
const TONES = { good: 'success', fair: 'warning', low: 'danger' };

const CountResults = ({ traffic, videoId }) => (
    <div className="space-y-3">
        <p className="text-sm">
            <Badge>Video-derived</Badge> <span className="text-muted">Counted over {traffic.seconds} seconds of footage.</span>
        </p>
        <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                    <tr className="border-b border-line">
                        <th className="px-3 py-2 font-medium">Direction</th>
                        <th className="px-3 py-2 font-medium">Crossed</th>
                        <th className="px-3 py-2 font-medium">Estimated per hour</th>
                        <th className="px-3 py-2 font-medium">Data quality</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {Object.entries(traffic.directions).map(([name, d]) => (
                        <tr key={name} className="border-b border-line align-top last:border-0">
                            <td className="px-3 py-2">{HEADINGS[name]}</td>
                            <td className="px-3 py-2">
                                <span className="font-semibold">{d.total}</span>
                                <span className="block text-xs text-muted">{Object.entries(d.classes).map(([type, n]) => `${n} ${type}`).join(', ')}</span>
                            </td>
                            <td className="px-3 py-2">
                                <span className="font-semibold">{d.estimate.per_hour}</span>
                                <span className="block text-xs text-muted">likely {d.estimate.low} to {d.estimate.high}</span>
                            </td>
                            <td className="px-3 py-2"><Badge tone={TONES[d.quality]}>{d.quality}</Badge></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
        {traffic.warnings.map((warning) => <p key={warning} className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{warning}</p>)}
        <p className="text-xs text-muted">The hourly figure assumes the whole hour looks like this clip. The range covers chance only, not rush hour against night.</p>
        {Object.values(traffic.directions).some((d) => d.total > 0) && (
            <Link to={`/signals?video=${videoId}`} className="inline-block text-sm font-medium underline">Use these results in the signal simulator</Link>
        )}
    </div>
);

export default CountResults;
