import { useEffect, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { FcGoogle } from 'react-icons/fc';
import { Navigate } from 'react-router-dom';
import { Button, Card, Field, inputClass } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const providers = [
  { id: 'google', label: 'Google', Logo: FcGoogle },
  { id: 'github', label: 'GitHub', Logo: FaGithub },
];

// Ask Supabase which providers are switched on, so no button leads to an error page.
const useEnabledProviders = () => {
  const [enabled, setEnabled] = useState({ google: true });
  useEffect(() => {
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((settings) => settings?.external && setEnabled(settings.external))
      .catch(() => {});
  }, []);
  return enabled;
};

const LoginPage = () => {
  const { user, signInWithProvider, signInWithEmail } = useAuth();
  const enabled = useEnabledProviders();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  if (user) return <Navigate to="/dashboard" replace />;

  const login = async (provider) => {
    try { setError(null); await signInWithProvider(provider); } catch (err) { setError(err.message); }
  };

  const sendLink = async (event) => {
    event.preventDefault();
    setError(null);
    setSending(true);
    try { await signInWithEmail(email.trim()); setSentTo(email.trim()); } catch (err) { setError(err.message); }
    setSending(false);
  };

  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-sm p-8">
        <div className="h-1 w-12 bg-data" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">SmartWay Traffic</h1>
        <p className="mt-2 text-sm text-muted">Vehicle detection, incident reports and signal simulation from road footage.</p>

        <div className="mt-8 space-y-3">
          {providers.filter(({ id }) => enabled[id]).map(({ id, label, Logo }) => (
            <Button key={id} variant="secondary" className="h-11 w-full" icon={<Logo className="text-lg" />} onClick={() => login(id)}>
              Continue with {label}
            </Button>
          ))}
        </div>

        {enabled.email && (
          <>
            <div className="my-6 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
            </div>
            {sentTo ? (
              <div className="text-sm" role="status">
                <p>Check <strong className="break-all">{sentTo}</strong> for your sign-in link. Open it in this browser.</p>
                <Button variant="ghost" size="sm" className="mt-3 -ml-3" onClick={() => setSentTo(null)}>Use another email</Button>
              </div>
            ) : (
              <form onSubmit={sendLink} className="space-y-3">
                <Field label="Email">
                  <input type="email" required autoComplete="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Button type="submit" className="h-11 w-full" loading={sending}>Email me a sign-in link</Button>
              </form>
            )}
          </>
        )}

        {error && <p className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">{error}</p>}
      </Card>
    </div>
  );
};

export default LoginPage;
