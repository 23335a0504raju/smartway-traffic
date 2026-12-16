export async function findMember(supabase, email) {
    const { data, error } = await supabase.from('app_members').select('role, status').eq('email', email);
    if (error) throw error;
    return data?.[0];
}
