import { Badge, Panel } from '../../shared/ui';
import { ROADS } from './sim/signalSim';

const LIGHT = { green: 'success', yellow: 'warning', red: 'danger' };
// vehicles standing on one lane
const levelOf = (queue) => (queue > 12 ? 'Heavy' : queue > 4 ? 'Moderate' : 'Light');

/** What each road looks like right now in the simulation. */
const JunctionStatus = ({ roads, lights, types, closed }) => (
    <Panel title="Junction right now" description="Simulated. Light: up to 4 standing, moderate: 5 to 12, heavy: 13 or more" bodyClassName="p-0">
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                    <tr className="border-b border-line">
                        <th className="px-5 py-2 font-medium">Road</th>
                        <th className="px-2 py-2 font-medium">Signal</th>
                        <th className="px-2 py-2 font-medium">Standing</th>
                        <th className="px-2 py-2 font-medium">Longest wait</th>
                        <th className="px-2 py-2 font-medium">Congestion</th>
                        <th className="px-5 py-2 font-medium">On the road</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {ROADS.map((road) => (
                        <tr key={road} className="border-b border-line last:border-0">
                            <td className="px-5 py-2 font-medium capitalize">{road}</td>
                            <td className="px-2 py-2"><Badge tone={LIGHT[lights[road]]}>{lights[road]}</Badge></td>
                            <td className="px-2 py-2">{roads[road].queue}</td>
                            <td className="px-2 py-2">{Math.floor(roads[road].longestWait)}s</td>
                            <td className="px-2 py-2">{closed === road ? <Badge tone="danger">Closed</Badge> : levelOf(roads[road].queue)}</td>
                            <td className="px-5 py-2 text-xs text-muted">{Object.entries(types[road]).map(([type, n]) => `${n} ${type}`).join(', ') || 'empty'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    </Panel>
);

export default JunctionStatus;
