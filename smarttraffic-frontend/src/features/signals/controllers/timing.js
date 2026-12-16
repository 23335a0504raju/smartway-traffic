// Numbers shared by the controllers and the traffic model. Metres and seconds.
export const YELLOW = 3;
export const ALL_RED = 2;
export const MIN_GREEN = 7;
// Measured from the model: vehicles per hour that cross one lane on a steady green.
// Lower when some of them slow down to turn.
export const SATURATION = { paired: 1700, single: 1650 };
// per phase: getting a queue moving, plus the all-red gap
export const LOST_PER_PHASE = 4;
