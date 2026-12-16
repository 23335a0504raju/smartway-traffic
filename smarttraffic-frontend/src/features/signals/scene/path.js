// Where a vehicle is on screen, from how far it has driven. No drawing here.
// x grows to the east side of the picture, z towards the viewer; heading is about the y axis.
import { BOX, CROSSING, STOP_LINE } from '../sim/signalSim.js';

const LANE = 3.5; // from the middle of the road to the middle of the lane
const TURNED = { north: 0, south: Math.PI, west: Math.PI / 2, east: -Math.PI / 2 };

/** For the north road, which drives towards +z keeping left (+x). */
function northPose(turn, p) {
    const driven = p + BOX; // metres into the junction
    if (driven <= 0 || turn === 'straight') return [LANE, p, 0];
    const length = CROSSING[turn];
    if (turn === 'left') {
        const radius = BOX - LANE;
        const angle = Math.min(driven, length) / radius;
        const past = Math.max(0, driven - length);
        return [BOX - radius * Math.cos(angle) + past, -BOX + radius * Math.sin(angle), angle];
    }
    const radius = BOX + LANE;
    const angle = Math.min(driven, length) / radius;
    const past = Math.max(0, driven - length);
    return [-BOX + radius * Math.cos(angle) - past, -BOX + radius * Math.sin(angle), -angle];
}

/** [x, z, heading] of the point `s` metres along a road's lane, going `turn`. */
export function poseAt(road, turn, s) {
    const [x, z, heading] = northPose(turn, s - STOP_LINE - BOX);
    const h = TURNED[road];
    return [x * Math.cos(h) + z * Math.sin(h), -x * Math.sin(h) + z * Math.cos(h), heading + h];
}
