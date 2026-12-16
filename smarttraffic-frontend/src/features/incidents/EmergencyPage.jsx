import { useCallback, useEffect, useState } from 'react';
import SnapshotImage from '../../shared/SnapshotImage';
import { Badge, Card, EmptyState, ErrorState, Loading, Page, Panel } from '../../shared/ui';
import { apiError, apiFetch } from '../../shared/api';
import { sanitizeReport } from '../../shared/sanitize';
import { formatDateTime, incidentLabel, locationOf, reportOf } from '../../shared/traffic';

const maps = (query) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
const linkButton = 'inline-flex h-10 items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-fg hover:bg-surface-2';

const EmergencyPage = () => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [activeId, setActiveId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/emergencies');
      if (!res.ok) throw new Error(await apiError(res, 'Could not load emergencies'));
      setItems(await res.json());
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const selected = items?.find((i) => i.id === activeId) || items?.[0];
  const location = selected && locationOf(selected.videos);
  const report = selected && reportOf(selected);

  return (
    <Page title="Emergencies" description="Analyses where the system detected an incident.">
      {error ? <Card><ErrorState message={error} onRetry={load} /></Card>
        : !items ? <Card><Loading label="Loading incidents..." /></Card>
          : !items.length ? <Card><EmptyState title="No emergencies detected">Incidents found in analyzed footage will appear here.</EmptyState></Card>
            : (
              <div className="grid items-start gap-3 lg:grid-cols-[320px_1fr]">
                <Panel title="Incidents" description={`${items.length} recorded`} bodyClassName="max-h-72 divide-y divide-line overflow-y-auto lg:max-h-[70vh]">
                  {items.map((item) => (
                    <button key={item.id} type="button" onClick={() => setActiveId(item.id)} aria-pressed={item.id === selected.id}
                      className={`block w-full px-5 py-3 text-left ${item.id === selected.id ? 'bg-surface-2 shadow-[inset_3px_0_0_var(--danger)]' : 'hover:bg-surface-2'}`}>
                      <span className="block truncate text-sm font-medium">{incidentLabel(item.analysis_data)}</span>
                      <span className="block truncate text-xs text-muted">{locationOf(item.videos)} · {formatDateTime(item.created_at)}</span>
                    </button>
                  ))}
                </Panel>
                <Panel title={incidentLabel(selected.analysis_data)} description={`${location} · ${formatDateTime(selected.created_at)}`}
                  action={selected.analysis_data?.severity && <Badge tone="danger">{selected.analysis_data.severity} severity</Badge>}>
                  <div className="space-y-4">
                    {selected.snapshot_url
                      ? <SnapshotImage path={selected.snapshot_url} alt="Incident snapshot" className="max-h-[420px] w-full rounded-lg bg-surface-2 object-contain" />
                      : <div className="rounded-lg bg-surface-2 py-10 text-center text-sm text-muted">No snapshot for this incident</div>}
                    <div className="flex flex-wrap gap-2">
                      <a className={linkButton} target="_blank" rel="noreferrer" href={maps(location)}>Open in Maps</a>
                      <a className={linkButton} target="_blank" rel="noreferrer" href={maps(`hospitals near ${location}`)}>Find nearby hospitals</a>
                    </div>
                    {report && <div className="report-content border-t border-line pt-4" dangerouslySetInnerHTML={{ __html: sanitizeReport(report) }} />}
                  </div>
                </Panel>
              </div>
            )}
    </Page>
  );
};

export default EmergencyPage;
