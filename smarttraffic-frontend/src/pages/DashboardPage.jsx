import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SnapshotImage from '../components/Common/SnapshotImage';
import { Badge, Button, EmptyState, ErrorState, Loading, Modal, Page, Panel, Stat } from '../components/ui';
import { apiFetch } from '../lib/api';
import { sanitizeReport } from '../lib/sanitize';
import { supabase } from '../lib/supabaseClient';
import { formatDate, formatDateTime, incidentLabel, locationOf, normalizeSummary, reportOf, sumCounts, vehicleCounts } from '../lib/traffic';

const viewAll = (to) => <Link to={to} className="text-xs font-medium underline underline-offset-4">View all</Link>;

const VideoDetails = ({ video, onClose }) => {
  const [log, setLog] = useState(undefined);
  useEffect(() => {
    let cancelled = false;
    supabase.from('traffic_logs').select('detailed_analysis, snapshot_url')
      .eq('video_id', video.id).order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => { if (!cancelled) setLog(data?.[0] ?? null); });
    return () => { cancelled = true; };
  }, [video.id]);

  const counts = vehicleCounts(video.analysis_summary);
  const report = reportOf(log);
  return (
    <Modal title="Video analysis" subtitle={video.filename} onClose={onClose}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {log?.snapshot_url && <SnapshotImage path={log.snapshot_url} alt="Snapshot from the video" className="max-h-64 w-full rounded-lg object-cover" />}
      <p className="text-sm text-muted">{locationOf(video)} · {formatDate(video.created_at)} · {sumCounts(counts)} vehicles</p>
      <div className="flex flex-wrap gap-2">
        {counts.map(([type, n]) => <Badge key={type}><span className="capitalize">{type}</span><b className="text-fg">{n}</b></Badge>)}
      </div>
      {log === undefined ? <p className="text-sm text-muted">Loading...</p>
        : report ? <div className="report-content border-t border-line pt-4" dangerouslySetInnerHTML={{ __html: sanitizeReport(report) }} />
          : <p className="text-sm text-muted">No AI report yet. Run this video in Live detection and save the results.</p>}
    </Modal>
  );
};

const DashboardPage = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const close = useCallback(() => setSelected(null), []);

  const load = useCallback(async () => {
    try {
      const [logs, videos, sumo] = await Promise.all([
        supabase.from('traffic_logs').select('id, vehicle_count, emergency_detected, analysis_data, created_at, videos(road_name, city)').order('created_at', { ascending: false }).limit(30),
        apiFetch('/api/videos'),
        apiFetch('/api/sumo/sessions'),
      ]);
      if (logs.error || !videos.ok) throw new Error('load failed');
      setData({ logs: logs.data || [], videos: await videos.json(), sumo: sumo.ok ? await sumo.json() : [] });
      setError(null);
    } catch (err) {
      console.error(err);
      setError('Could not load the dashboard. The server may be waking up.');
    }
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('dashboard-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'traffic_logs' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  if (!data) return <Page title="Dashboard">{error ? <ErrorState message={error} onRetry={load} /> : <Loading />}</Page>;

  const { logs, videos, sumo } = data;
  const vehicles = logs.reduce((n, l) => n + (l.vehicle_count || 0), 0);
  const incidents = logs.filter((l) => l.emergency_detected);
  const chart = [...logs].reverse().map((l) => ({ time: formatDate(l.created_at).replace(/,? \d{4}/, ''), vehicles: l.vehicle_count || 0 }));
  const tick = { fontSize: 11, fill: 'var(--muted)' };

  return (
    <Page title="Dashboard" description={`Based on the last ${logs.length} saved analyses.`}>
      {selected && <VideoDetails video={selected} onClose={close} />}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Vehicles detected" value={vehicles.toLocaleString()} />
        <Stat label="Incidents" value={incidents.length} tone={incidents.length ? 'danger' : undefined} />
        <Stat label="Vehicles per analysis" value={logs.length ? Math.round(vehicles / logs.length) : 0} />
        <Stat label="Videos" value={videos.length} hint={`${sumo.length} SUMO simulations`} />
      </div>
      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Traffic volume" description="Vehicles per saved analysis">
          {chart.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="time" tick={tick} tickLine={false} axisLine={false} minTickGap={40} />
                <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, fontSize: 12 }} />
                <Area type="linear" dataKey="vehicles" name="Vehicles" stroke="var(--data)" strokeWidth={2} fill="var(--data)" fillOpacity={0.1} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState title="No data yet">Saved analyses will appear here.</EmptyState>}
        </Panel>
        <Panel title="Recent incidents" bodyClassName="divide-y divide-line" action={viewAll('/emergency')}>
          {incidents.length ? incidents.slice(0, 5).map((l) => (
            <div key={l.id} className="px-5 py-3">
              <div className="truncate text-sm font-medium text-danger">{incidentLabel(l.analysis_data)}</div>
              <div className="truncate text-xs text-muted">{locationOf(l.videos)} · {formatDateTime(l.created_at)}</div>
            </div>
          )) : <EmptyState title="All clear">No incidents in recent analyses.</EmptyState>}
        </Panel>
        <Panel className="xl:col-span-2" title="Recent videos" bodyClassName="divide-y divide-line" action={viewAll('/analysis')}>
          {videos.length ? videos.slice(0, 5).map((v) => (
            <button key={v.id} type="button" onClick={() => setSelected(v)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{v.filename}</span>
                <span className="block truncate text-xs text-muted">{locationOf(v)} · {formatDate(v.created_at)}</span>
              </span>
              {v.status !== 'processed' ? <Badge tone="warning">{String(v.status).replace(/_/g, ' ')}</Badge>
                : normalizeSummary(v.analysis_summary).emergency === true ? <Badge tone="danger">Incident</Badge> : <Badge tone="success">Analyzed</Badge>}
            </button>
          )) : <EmptyState title="No videos yet">Upload footage from the Videos page.</EmptyState>}
        </Panel>
        <Panel title="SUMO simulations" bodyClassName="divide-y divide-line" action={viewAll('/sumo-history')}>
          {sumo.length ? sumo.slice(0, 5).map((s) => (
            <div key={s.id} className="px-5 py-3">
              <div className="truncate text-sm font-medium">{s.network_name}</div>
              <div className="text-xs text-muted">{s.total_vehicles} vehicles · {s.junction_count} junctions</div>
            </div>
          )) : <EmptyState title="No simulations yet" />}
        </Panel>
      </div>
    </Page>
  );
};

export default DashboardPage;
