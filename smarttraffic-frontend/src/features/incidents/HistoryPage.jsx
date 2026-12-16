import { useCallback, useEffect, useState } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import SnapshotImage from '../../shared/SnapshotImage';
import { Badge, Card, EmptyState, ErrorState, Loading, Page, Segmented, usePagination } from '../../shared/ui';
import { sanitizeReport } from '../../shared/sanitize';
import { supabase } from '../../shared/supabaseClient';
import { formatDateTime, incidentLabel, reportOf, sumCounts, vehicleCounts, needsReview } from '../../shared/traffic';

const HistoryPage = () => {
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('traffic_logs').select('*, videos(filename)').order('created_at', { ascending: false });
    if (error) return setError('Could not load reports.');
    setError(null);
    setLogs(data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = (logs || []).filter((l) => filter === 'all' || (filter === 'incident') === !!l.emergency_detected);
  const { visible, pager } = usePagination(filtered, 10);

  return (
    <Page title="Reports" description="Every analysis, with its snapshot and, once saved, its AI report."
      actions={<Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'incident', label: 'Incidents' }, { value: 'normal', label: 'Normal' }]} />}>
      {error ? <Card><ErrorState message={error} onRetry={load} /></Card>
        : !logs ? <Card><Loading label="Loading reports..." /></Card>
          : !filtered.length ? <Card><EmptyState title="No reports here">Upload footage to create one.</EmptyState></Card>
            : (
              <>
                <Card className="divide-y divide-line">
                  {visible.map((log) => {
                    const open = openId === log.id;
                    const counts = vehicleCounts(log.analysis_data);
                    const report = reportOf(log);
                    return (
                      <div key={log.id}>
                        <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : log.id)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-surface-2">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{log.videos?.filename || 'Deleted video'}</span>
                            <span className="block text-xs text-muted">{formatDateTime(log.created_at)} · {sumCounts(counts)} vehicles</span>
                          </span>
                          {log.emergency_detected ? <Badge tone="danger">{incidentLabel(log.analysis_data)}</Badge>
                            : needsReview(log.analysis_data) ? <Badge tone="warning">Needs review</Badge>
                              : <Badge tone="success">Normal</Badge>}
                          <FiChevronDown className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                        </button>
                        {open && (
                          <div className={`grid gap-5 border-t border-line bg-surface-2 p-4 ${log.snapshot_url ? 'md:grid-cols-[280px_1fr]' : ''}`}>
                            {log.snapshot_url && <div><SnapshotImage path={log.snapshot_url} alt="Event snapshot" className="w-full rounded-lg" /></div>}
                            <div className="min-w-0">
                              <div className="mb-3 flex flex-wrap gap-x-4 text-xs">{counts.map(([type, n]) => <span key={type} className="capitalize text-muted">{type} <b className="text-fg">{n}</b></span>)}</div>
                              {report ? <div className="report-content" dangerouslySetInnerHTML={{ __html: sanitizeReport(report) }} />
                                : <p className="text-sm text-muted">No AI report was generated for this analysis.</p>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </Card>
                {pager}
              </>
            )}
    </Page>
  );
};

export default HistoryPage;
