import { useEffect, useState } from 'react';
import { Badge, Card, EmptyState, Loading, Page } from '../components/ui';
import { formatDateTime } from '../lib/traffic';
import { supabase } from '../lib/supabaseClient';

const SumoHistoryPage = () => {
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchSumoSessions();
    }, []);

    const fetchSumoSessions = async () => {
        try {
            const { data, error } = await supabase
                .from('sumo_sessions')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setSessions(data || []);
        } catch (error) {
            console.error('Error fetching SUMO sessions:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Page title="SUMO history" description="Road networks you have analyzed.">
            {loading ? <Card><Loading label="Loading history..." /></Card>
                : !sessions.length ? <Card><EmptyState title="No simulations yet">Upload a model in the SUMO simulator to get started.</EmptyState></Card>
                    : (
                        <Card className="divide-y divide-line">
                            {sessions.map((s) => (
                                <div key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
                                    <div className="min-w-40 flex-1">
                                        <div className="text-sm font-medium">{s.network_name}</div>
                                        <div className="text-xs text-muted">{formatDateTime(s.created_at)} · {s.total_vehicles} vehicles · {s.junction_count} junctions</div>
                                    </div>
                                    <div className="flex flex-wrap gap-x-4 text-xs">
                                        {Object.entries(s.vehicle_summary || {}).map(([type, n]) => n > 0 && <span key={type} className="capitalize text-muted">{type} <b className="tabular-nums text-fg">{n}</b></span>)}
                                    </div>
                                    {s.emergency_detected ? <Badge tone="danger">Ambulance</Badge> : <Badge tone="success">Normal</Badge>}
                                </div>
                            ))}
                        </Card>
                    )}
        </Page>
    );
};

export default SumoHistoryPage;
