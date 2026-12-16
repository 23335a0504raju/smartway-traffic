import { useAuth } from '../../context/AuthContext';

import { Button, Loading } from '../ui';

const box = 'flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center';

/** Renders the app only once the backend has confirmed this user has a role. */
const AccessGate = ({ children }) => {
    const { user, access, retryAccess, signOut } = useAuth();

    if (access.status === 'granted') return children;

    if (access.status === 'pending') {
        return (
            <div className={box}>
                <h1 className="text-2xl font-semibold">Waiting for approval</h1>
                <p>{access.message}</p>
                <p className="text-sm text-muted">Signed in as {user?.email}</p>
                <div className="flex gap-3">
                    <Button onClick={retryAccess}>Check again</Button>
                    <Button variant="secondary" onClick={signOut}>Sign out</Button>
                </div>
            </div>
        );
    }

    if (access.status === 'denied') {
        return (
            <div className={box}>
                <h1 className="text-2xl font-semibold">No access</h1>
                <p>{access.message || 'This account cannot use the app.'}</p>
                <p className="text-sm text-muted">Signed in as {user?.email}</p>
                <Button onClick={signOut}>Sign out</Button>
            </div>
        );
    }

    if (access.status === 'error') {
        return (
            <div className={box}>
                <h1 className="text-2xl font-semibold">Can't reach the server</h1>
                <p>It may be waking up. This can take up to a minute.</p>
                <div className="flex gap-3">
                    <Button onClick={retryAccess}>Try again</Button>
                    <Button variant="secondary" onClick={signOut}>Sign out</Button>
                </div>
            </div>
        );
    }

    return <div className={box}><Loading label="Checking access..." /></div>;
};

export default AccessGate;
