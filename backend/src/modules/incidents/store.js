// One traffic log per video: saving again updates it instead of adding another.
export async function saveTrafficLog(supabase, row) {
    const { data: existing, error: findError } = await supabase
        .from('traffic_logs')
        .select('id')
        .eq('video_id', row.video_id)
        .order('created_at', { ascending: false })
        .limit(1);
    if (findError) throw findError;

    const table = supabase.from('traffic_logs');
    // an update without a report or picture must not wipe the ones already saved
    const changes = Object.fromEntries(Object.entries(row)
        .filter(([key, value]) => value !== null || !['detailed_analysis', 'snapshot_url'].includes(key)));
    const { error } = existing?.length ? await table.update(changes).eq('id', existing[0].id) : await table.insert([row]);
    if (error) throw error;
}
