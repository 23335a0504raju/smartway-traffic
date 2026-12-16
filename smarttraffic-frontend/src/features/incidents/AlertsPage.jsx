import { useCallback, useEffect, useState } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, Page, inputClass, usePagination } from '../../shared/ui';
import { sanitizeReport } from '../../shared/sanitize';
import { supabase } from '../../shared/supabaseClient';
import { formatDateTime, locationOf, reportOf } from '../../shared/traffic';

const usable = (report) => report && !/^(AI Analysis Failed|AI Report not generated)/.test(report);

const AlertsPage = () => {
  const [alerts, setAlerts] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('alert_messages')
      .select('*, videos(filename, road_name, city, traffic_logs(created_at, detailed_analysis))')
      .order('created_at', { ascending: false });
    if (error) return setError('Could not load alerts.');
    setError(null);
    setAlerts(data.map((a) => ({
      ...a,
      location: locationOf(a.videos),
      report: [...(a.videos?.traffic_logs || [])].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).map(reportOf).find(usable),
    })));
  }, []);
  useEffect(() => { load(); }, [load]);

  const q = search.trim().toLowerCase();
  const filtered = (alerts || []).filter((a) => !q || `${a.location} ${a.message} ${a.type}`.toLowerCase().includes(q));
  const { visible, pager } = usePagination(filtered, 10);

  return (
    <Page title="Alerts" description="Notifications raised by the system."
      actions={<Button variant="secondary" onClick={load}>Refresh</Button>}>
      <input className={`${inputClass} mb-3`} placeholder="Search by location or message" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search alerts" />
      {error ? <Card><ErrorState message={error} onRetry={load} /></Card>
        : !alerts ? <Card><Loading label="Loading alerts..." /></Card>
          : !filtered.length ? <Card><EmptyState title="No alerts">{q ? 'Nothing matches your search.' : 'You are all caught up.'}</EmptyState></Card>
            : (
              <>
                <Card className="divide-y divide-line">
                  {visible.map((a) => {
                    const open = openId === a.id;
                    return (
                      <div key={a.id}>
                        <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : a.id)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-surface-2">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{a.location}</span>
                            <span className="block truncate text-xs text-muted">{formatDateTime(a.created_at)}</span>
                          </span>
                          <Badge tone={a.type === 'Emergency' ? 'danger' : 'warning'}>{a.type}</Badge>
                          <FiChevronDown className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                        </button>
                        {open && (
                          <div className="space-y-4 border-t border-line bg-surface-2 p-4">
                            <p className="whitespace-pre-line text-sm">{a.message?.trim()}</p>
                            {a.report && <div className="report-content border-t border-line pt-4" dangerouslySetInnerHTML={{ __html: sanitizeReport(a.report) }} />}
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

export default AlertsPage;
