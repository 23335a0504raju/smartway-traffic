// One measure, one bar per controller. Each measure gets its own chart and scale.
const show = (n) => (n >= 100 ? Math.round(n) : n.toFixed(1));

const MetricBars = ({ metric, results, controllers }) => {
    const max = Math.max(...Object.values(results).map((r) => r[metric.id]?.mean ?? 0));
    return (
        <figure className="rounded-lg border border-line p-4">
            <figcaption className="mb-3 text-sm font-semibold">
                {metric.label}{metric.unit && <span className="font-normal text-muted"> ({metric.unit})</span>}
                <span className="block text-xs font-normal text-muted">{metric.lowerIsBetter ? 'Lower is better' : 'Higher is better'}</span>
            </figcaption>
            <div className="space-y-2">
                {Object.entries(controllers).map(([id, { label }]) => {
                    const value = results[id][metric.id];
                    if (!value) return null;
                    const change = id !== 'fixed' && value.change !== null ? `, ${value.change > 0 ? '+' : ''}${value.change.toFixed(0)}% against fixed time` : '';
                    return (
                        <div key={id} className="grid grid-cols-[112px_1fr_48px] items-center gap-2 text-xs"
                            title={`${label}: ${show(value.mean)} ${metric.unit} (spread across seeds ±${value.sd.toFixed(1)})${change}`}>
                            <span className="truncate text-muted">{label}</span>
                            <span className="h-4">
                                <span className="block h-full rounded-r bg-[var(--data)]" style={{ width: `${max ? (100 * value.mean) / max : 0}%` }} />
                            </span>
                            <span className="text-right font-semibold tabular-nums">{show(value.mean)}</span>
                        </div>
                    );
                })}
            </div>
        </figure>
    );
};

export default MetricBars;
