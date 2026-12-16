// Numbers shared by the controllers and the traffic model. Metres and seconds.
export const YELLOW = 3;
export const ALL_RED = 2;
export const MIN_GREEN = 7;
export const FIXED_PLAN = { NS: 30, EW: 30 };
// Measured from the model: vehicles per hour that cross one lane on a steady green.
export const SATURATION = 1700;
// per phase: getting a queue moving, plus the all-red gap
export const LOST_PER_PHASE = 4;
