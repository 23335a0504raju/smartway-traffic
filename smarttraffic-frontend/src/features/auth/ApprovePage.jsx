import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Card } from '../../shared/ui';
import { apiError, apiFetch } from '../../shared/api';

// Opened from the approval email. Nothing happens until a button is pressed,
// because mail scanners open links on their own.
const ApprovePage = () => {
  const [params] = useSearchParams();
  const request = Object.fromEntries(params);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const decide = async (decision) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, decision }),
      });
      if (!res.ok) setError(await apiError(res, 'That did not work'));
      else setResult(decision === 'approve' ? 'Approved. They can use the app now.' : 'Rejected. They cannot use the app.');
    } catch {
      setError('Could not reach the server. It may be waking up, try again in a minute.');
    }
    setBusy(false);
  };

  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-sm p-8">
        <div className="h-1 w-12 bg-data" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Access request</h1>
        <p className="mt-2 break-all text-sm"><strong>{request.email || 'Unknown'}</strong></p>
        {result ? <p className="mt-6 text-sm" role="status">{result}</p> : (
          <>
            <p className="mt-1 text-sm text-muted">wants to use SmartWay Traffic as an admin. They will only see their own data.</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button loading={busy} onClick={() => decide('approve')}>Approve</Button>
              <Button variant="danger" disabled={busy} onClick={() => decide('reject')}>Reject</Button>
            </div>
          </>
        )}
        {error && <p className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">{error}</p>}
      </Card>
    </div>
  );
};

export default ApprovePage;
