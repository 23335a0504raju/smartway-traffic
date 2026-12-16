// The signal simulator: sim/ is the model (no drawing), scene/ draws it.
import { lazy } from 'react';

// loaded on demand: the 3D library is large
export const SignalSimPage = lazy(() => import('./SignalSimPage'));
