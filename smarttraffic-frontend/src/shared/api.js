import { supabase } from './supabaseClient';

/** fetch() against our backend, with the logged-in user's access token attached. */
export async function apiFetch(path, options = {}) {
    const { data: { session } } = await supabase.auth.getSession();
    const headers = new Headers(options.headers);
    if (session) headers.set('Authorization', `Bearer ${session.access_token}`);
    return fetch(`${import.meta.env.VITE_BACKEND_URL}${path}`, { ...options, headers });
}

/** Error message from a failed API response, with a fallback. */
export async function apiError(res, fallback) {
    const body = await res.json().catch(() => null);
    return body?.error || fallback;
}
