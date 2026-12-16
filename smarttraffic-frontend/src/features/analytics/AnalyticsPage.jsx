import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, EmptyState, ErrorState, Loading, Page, Panel, Segmented, Stat } from '../../shared/ui';
import { supabase } from '../../shared/supabaseClient';
import { apiFetch } from '../../shared/api';
import { useAuth } from '../auth';
import { SATURATION, loadHistory } from '../signals';
import { AccidentRecords, Congestion, Experiments } from './Records';
import { formatDate, sumCounts, vehicleCounts } from '../../shared/traffic';

const tick = { fontSize: 11, fill: 'var(--muted)' };
const tooltip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, fontSize: 12 }, cursor: { fill: 'var(--surface-2)' } };
const cutoff = (days) => (days ? Date.now() - days * 86400000 : 0);

const PerDay = ({ data, dataKey, name, color }) => (
  <ResponsiveContainer width="100%" height={240}>
    <BarChart data={data} margin={{ top: 8, right: 8, left: -20 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" />
      <XAxis dataKey="day" tick={tick} tickLine={false} axisLine={false} minTickGap={32} />
      <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
      <Tooltip {...tooltip} />
      <Bar dataKey={dataKey} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={24} />
    </BarChart>
  </ResponsiveContainer>
);

const AnalyticsPage = () => {
  const { user } = useAuth();
  const [history] = useState(() => loadHistory(window.localStorage, user?.email));
  const [videos, setVideos] = useState([]);
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState(null);
  const [range, setRange] = useState(() => ({ days: 30, since: cutoff(30) }));

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('traffic_logs')
      .select('video_id, vehicle_count, emergency_detected, analysis_data, created_at').order('created_at', { ascending: true });
    if (error) return setError('Could not load analytics.');
    setError(null);
    setLogs(data);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    // counted traffic is optional here: without it the other figures still show
    apiFetch('/api/videos').then((res) => (res.ok ? res.json() : [])).then(setVideos).catch(() => {});
  }, []);

  const rows = (logs || []).filter((l) => new Date(l.created_at) >= range.since);
  const days = new Map();
  const mix = new Map();
  for (const log of rows) {
    const key = new Date(log.created_at).toDateString();
    const day = days.get(key) || { day: formatDate(log.created_at).replace(/,? \d{4}/, ''), vehicles: 0, incidents: 0 };
    day.vehicles += log.vehicle_count || 0;
    day.incidents += log.emergency_detected ? 1 : 0;
    days.set(key, day);
    for (const [type, n] of vehicleCounts(log.analysis_data)) mix.set(type, (mix.get(type) || 0) + n);
  }
  const daily = [...days.values()];
  const mixData = [...mix].map(([type, count]) => ({ type: type[0].toUpperCase() + type.slice(1), count })).sort((a, b) => b.count - a.count);
  const incidents = rows.filter((l) => l.emergency_detected).length;

  return (
    <Page title="Analytics" description="Calculated from your analyzed footage."
      actions={<Segmented value={range.days} onChange={(d) => setRange({ days: d, since: cutoff(d) })} options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 0, label: 'All time' }]} />}>
      {error ? <Card><ErrorState message={error} onRetry={load} /></Card>
        : !logs ? <Card><Loading label="Loading analytics..." /></Card>
          : !rows.length ? <Card><EmptyState title="No data in this period">Upload some footage, or pick a longer range.</EmptyState></Card>
            : (
              <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <Stat label="Analyses" value={rows.length} />
                  <Stat label="Vehicles detected" value={sumCounts([...mix]).toLocaleString()} />
                  <Stat label="Incidents" value={incidents} tone={incidents ? 'danger' : undefined} />
                  <Stat label="Incident rate" value={`${Math.round((incidents / rows.length) * 100)}%`} hint="Share of analyses with an incident" />
                </div>
                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  <Panel className="lg:col-span-2" title="Vehicles per day"><PerDay data={daily} dataKey="vehicles" name="Vehicles" color="var(--data)" /></Panel>
                  <Panel title="Vehicle mix" description="Total detections by type">
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={mixData} layout="vertical" margin={{ right: 40 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="type" width={84} tick={tick} tickLine={false} axisLine={false} />
                        <Tooltip {...tooltip} />
                        <Bar dataKey="count" name="Detected" fill="var(--data)" radius={[0, 4, 4, 0]} barSize={18}>
                          <LabelList dataKey="count" position="right" style={{ fontSize: 11, fill: 'var(--muted)' }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </Panel>
                  <Panel title="Incidents per day"><PerDay data={daily} dataKey="incidents" name="Incidents" color="var(--danger)" /></Panel>
                </div>
              </>
            )}
      {logs && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <AccidentRecords logs={rows} />
          <Congestion videos={videos.filter((v) => new Date(v.created_at) >= range.since)} capacity={SATURATION.paired} />
          <div className="lg:col-span-2"><Experiments history={history} /></div>
        </div>
      )}
    </Page>
  );
};

export default AnalyticsPage;
