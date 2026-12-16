import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useToast } from '../components/Common/Toast';
import { Badge, Button, Card, ErrorState, Loading, Page, Panel, inputClass, usePagination } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { apiError, apiFetch } from '../lib/api';
import { formatDateTime } from '../lib/traffic';

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const statuses = {
  pending: { tone: 'warning', label: 'Waiting' },
  approved: { tone: 'success', label: 'Active' },
  blocked: { tone: 'danger', label: 'Blocked' },
};

const UsersPage = () => {
  const { access } = useAuth();
  const notify = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const allowed = access.role === 'super_admin';

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/members');
      if (!res.ok) throw new Error(await apiError(res, 'Could not load users'));
      setData(await res.json());
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);

  const { visible, pager } = usePagination(data?.members || [], 10);

  if (!allowed) return <Navigate to="/dashboard" replace />;

  const send = async (path, options, done) => {
    setBusy(true);
    try {
      const res = await apiFetch(path, options);
      if (!res.ok) return notify(await apiError(res, 'That did not work'), 'error');
      notify(done);
      await load();
      return true;
    } catch {
      notify('Could not reach the server', 'error');
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (member, status, done) =>
    send(`/api/members/${encodeURIComponent(member)}`, json('PATCH', { status }), done);

  const add = async (e) => {
    e.preventDefault();
    if (await send('/api/members', json('POST', { email }), 'Admin added')) setEmail('');
  };

  return (
    <Page title="Users" description="Decide who can use this app. Admins only ever see their own data.">
      {error ? <Card><ErrorState message={error} onRetry={load} /></Card>
        : !data ? <Card><Loading label="Loading users..." /></Card>
          : (
            <div className="grid items-start gap-3 lg:grid-cols-[320px_1fr]">
              <div>
                <Panel title="Add an admin" description="Approved in advance, no request needed">
                  <form onSubmit={add} className="space-y-3">
                    <input type="email" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email of the new admin" />
                    <Button type="submit" className="w-full" disabled={busy}>Add</Button>
                  </form>
                </Panel>
              </div>
              <div className="min-w-0">
                <Card className="divide-y divide-line">
                  {visible.map((m) => (
                    <div key={m.email} className="flex flex-wrap items-center gap-3 p-4">
                      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                        <div className="break-all text-sm font-medium">{m.email}</div>
                        <div className="mt-0.5 text-xs text-muted">First seen {formatDateTime(m.created_at)}</div>
                      </div>
                      {m.role === 'super_admin' ? <Badge tone="brand">Super admin</Badge> : (
                        <>
                          <Badge tone={statuses[m.status].tone}>{statuses[m.status].label}</Badge>
                          {m.status !== 'approved' && (
                            <Button size="sm" disabled={busy} onClick={() => setStatus(m.email, 'approved', 'Access given')}>
                              {m.status === 'pending' ? 'Approve' : 'Unblock'}
                            </Button>
                          )}
                          {m.status !== 'blocked' && (
                            <Button variant="danger" size="sm" disabled={busy} onClick={() => setStatus(m.email, 'blocked', 'Access removed')}>
                              {m.status === 'pending' ? 'Reject' : 'Block'}
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </Card>
                {pager}
              </div>
            </div>
          )}
    </Page>
  );
};

export default UsersPage;
