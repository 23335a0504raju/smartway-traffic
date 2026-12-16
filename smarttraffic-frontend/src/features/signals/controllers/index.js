// The signal controllers. Each one only reads an observation of the junction and
// answers two things: should this green end, and who goes next. The traffic model
// does the rest.
import fixed from './fixed.js';
import queue from './queue.js';
import webster from './webster.js';

export const CONTROLLERS = { fixed, webster, queue };
export { websterPlan } from './webster.js';
export { FAIR_GREEN, MAX_GREEN, MAX_WAIT } from './queue.js';
export * from './phasing.js';
export * from './timing.js';
