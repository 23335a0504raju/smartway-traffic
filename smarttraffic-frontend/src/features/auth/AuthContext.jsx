import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../../shared/api';
import { supabase } from '../../shared/supabaseClient';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    // status: checking | granted | denied | error
    const [access, setAccess] = useState({ status: 'checking', role: null, message: null, userId: null });
    const [attempt, setAttempt] = useState(0);
    const userId = user?.id ?? null;

    useEffect(() => {
        if (!userId) return;
        let cancelled = false;
        const update = (status, role = null, message = null) => { if (!cancelled) setAccess({ status, role, message, userId }); };
        update('checking');
        apiFetch('/api/me')
            .then(async (res) => {
                if (res.ok) return update('granted', (await res.json()).role);
                if (res.status !== 401 && res.status !== 403) return update('error');
                const body = await res.json().catch(() => null);
                update(body?.status === 'pending' ? 'pending' : 'denied', null, body?.error);
            })
            .catch(() => update('error'));
        return () => { cancelled = true; };
    }, [userId, attempt]);

    useEffect(() => {
        // Check active session
        supabase.auth.getSession().then(({ data: { session } }) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        // Listen for changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        return () => subscription.unsubscribe();
    }, []);

    // Signing in only proves who you are. The backend still checks the allowed-users list.
    const redirectTo = `${window.location.origin}/dashboard`;

    const signInWithProvider = async (provider) => {
        const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
        if (error) throw error;
    };

    const signInWithEmail = async (email) => {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
    };

    const signOut = async () => {
        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
        } catch (error) {
            console.error('Error logging out:', error.message);
        }
    };

    const value = {
        user,
        loading,
        // never reuse the previous user's answer while a new check is pending
        access: access.userId === userId ? access : { status: 'checking', role: null },
        retryAccess: () => setAttempt((n) => n + 1),
        signInWithProvider,
        signInWithEmail,
        signOut
    };

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
