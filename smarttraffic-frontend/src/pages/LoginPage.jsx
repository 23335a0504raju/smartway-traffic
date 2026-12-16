import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Button, Card } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const LoginPage = () => {
  const { user, signInWithGoogle } = useAuth();
  const [error, setError] = useState(null);
  if (user) return <Navigate to="/dashboard" replace />;

  const login = async () => {
    try { setError(null); await signInWithGoogle(); } catch (err) { setError(err.message); }
  };

  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-sm p-8">
        <div className="h-1 w-12 bg-data" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">SmartWay Traffic</h1>
        <p className="mt-2 text-sm text-muted">Vehicle detection, incident reports and signal simulation from road footage.</p>
        <Button className="mt-8 h-11 w-full" onClick={login}>Continue with Google</Button>
        {error && <p className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      </Card>
    </div>
  );
};

export default LoginPage;
