// The signal simulator: sim/ is the model (no drawing), scene/ draws it,
// controllers/ decide the lights and benchmark/ compares them.
import { lazy } from 'react';

// loaded on demand: the 3D library is large
export const SignalSimPage = lazy(() => import('./SignalSimPage'));
export const ComparePage = lazy(() => import('./ComparePage'));
export { loadHistory } from './benchmark/history';
export { CONTROLLERS, SATURATION } from './controllers';
