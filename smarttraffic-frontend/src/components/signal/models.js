// Low-poly road scene and vehicles, built from simple shapes in code.
import * as THREE from 'three';
import { ROADS, STOP_LINE } from '../../lib/signalSim';

const materials = new Map();
export function material(color, options) {
    const key = `${color}${JSON.stringify(options || '')}`;
    if (!materials.has(key)) materials.set(key, new THREE.MeshLambertMaterial({ color, ...options }));
    return materials.get(key);
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const wheelGeometry = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12).rotateZ(Math.PI / 2);

function box(group, [w, h, d], [x, y, z], color, options) {
    const mesh = new THREE.Mesh(unitBox, material(color, options));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = h > 0.3;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
}

function wheels(group, width, positions, size = 1) {
    for (const z of positions) {
        for (const x of [-width / 2, width / 2]) {
            const wheel = new THREE.Mesh(wheelGeometry, material('#161616'));
            wheel.scale.setScalar(size);
            wheel.position.set(x, 0.45 * size, z);
            group.add(wheel);
        }
    }
}

const CAR_COLORS = ['#e8e6df', '#b9b7b0', '#3b3d40', '#8c2f28', '#2c4a63', '#d9a521', '#55664a'];
const GLASS = '#26343d';

/** A vehicle facing +z, centred on the ground. */
export function makeVehicle(type, id, length) {
    const g = new THREE.Group();
    const color = CAR_COLORS[id % CAR_COLORS.length];
    if (type === 'bike') {
        box(g, [0.35, 0.5, 1.5], [0, 0.75, 0], color);
        box(g, [0.55, 0.8, 0.45], [0, 1.4, -0.15], '#2f2f2d');
        box(g, [0.42, 0.42, 0.42], [0, 2, -0.05], '#d9a521');
        wheels(g, 0, [-0.7, 0.7], 0.85);
    } else if (type === 'bus') {
        box(g, [2.6, 2.4, length], [0, 1.95, 0], '#c4552d');
        box(g, [2.64, 0.8, length - 1], [0, 2.45, 0], GLASS);
        box(g, [2.4, 0.15, length - 0.6], [0, 3.22, 0], '#e8e6df');
        wheels(g, 2.5, [-length / 2 + 1.8, length / 2 - 1.8], 1.15);
    } else if (type === 'truck') {
        box(g, [2.5, 2.2, 2.2], [0, 1.85, length / 2 - 1.1], color);
        box(g, [2.54, 0.7, 0.9], [0, 2.35, length / 2 - 0.45], GLASS);
        box(g, [2.6, 2.5, length - 2.6], [0, 2.1, -1.25], '#9a988f');
        wheels(g, 2.4, [-length / 2 + 1.2, -length / 2 + 2.6, length / 2 - 1.2], 1.15);
    } else if (type === 'ambulance') {
        box(g, [2.3, 2, length - 1.6], [0, 1.65, -0.8], '#f4f3ee');
        box(g, [2.3, 1.4, 1.6], [0, 1.35, length / 2 - 0.8], '#f4f3ee');
        box(g, [2.34, 0.55, 1], [0, 1.75, length / 2 - 0.55], GLASS);
        box(g, [2.34, 0.35, length - 1.6], [0, 1.5, -0.8], '#c0231b');
        g.userData.beacons = [-0.55, 0.55].map((x) => box(g, [0.7, 0.3, 0.5], [x, 2.85, 0.4], '#20242a'));
        wheels(g, 2.2, [-length / 2 + 1.1, length / 2 - 1.1]);
    } else {
        box(g, [2, 0.8, length], [0, 0.85, 0], color);
        box(g, [1.85, 0.7, length * 0.5], [0, 1.6, -0.3], GLASS);
        box(g, [1.88, 0.12, length * 0.4], [0, 2, -0.3], color);
        box(g, [1.6, 0.2, 0.1], [0, 0.95, length / 2], '#fff4c2');
        box(g, [1.6, 0.2, 0.1], [0, 0.95, -length / 2], '#7d1d17');
        wheels(g, 2, [-length / 2 + 0.9, length / 2 - 0.9]);
    }
    return g;
}

export function flashBeacons(group, time) {
    const on = Math.floor(time * 4) % 2;
    group.userData.beacons?.forEach((light, i) => {
        light.material = material(i === on ? '#2f7bff' : '#c0231b', { emissive: i === on ? '#2f7bff' : '#c0231b' });
    });
}

/** Where a vehicle's centre is, `p` metres past the junction's middle, on each road. */
export const PLACE = {
    north: { at: (p) => [3.5, p], heading: 0 },
    south: { at: (p) => [-3.5, -p], heading: Math.PI },
    west: { at: (p) => [p, -3.5], heading: Math.PI / 2 },
    east: { at: (p) => [-p, 3.5], heading: -Math.PI / 2 },
};
export const fromCentre = (s) => s - STOP_LINE - 7;

const LAMPS = { red: '#ff3b30', yellow: '#ffb020', green: '#35d04f' };

function signalPole(road) {
    const g = new THREE.Group();
    box(g, [0.3, 5, 0.3], [0, 2.5, 0], '#2b2b28');
    box(g, [1, 2.7, 0.8], [0, 6, 0], '#161614');
    const lamps = {};
    Object.keys(LAMPS).forEach((name, i) => {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), material('#333330'));
        lamp.position.set(0, 6.8 - i * 0.8, -0.42);
        g.add(lamp);
        lamps[name] = lamp;
    });
    // left of the lane, at the stop line, facing the traffic
    const [x, z] = PLACE[road].at(-8);
    const side = [Math.cos(PLACE[road].heading), -Math.sin(PLACE[road].heading)];
    g.position.set(x + side[0] * 5.4, 0, z + side[1] * 5.4);
    g.rotation.y = PLACE[road].heading;
    g.userData.lamps = lamps;
    return g;
}

export function setLamp(pole, colour) {
    for (const [name, lamp] of Object.entries(pole.userData.lamps)) {
        const lit = name === colour;
        lamp.material = material(lit ? LAMPS[name] : '#333330', lit ? { emissive: LAMPS[name] } : undefined);
    }
}

/** Two crashed cars with smoke and a warning marker, centred on the spot. */
export function makeCrash() {
    const g = new THREE.Group();
    [[-1.4, 1.25, 3], [1.4, -1.3, 1]].forEach(([x, yaw, id]) => {
        const car = makeVehicle('car', id, 4);
        car.position.set(x, 0, x * 0.3);
        car.rotation.y = yaw;
        g.add(car);
    });
    [[0, 2.4, 1.1], [0.4, 3.6, 1.5], [-0.2, 5, 1.9]].forEach(([x, y, size]) => {
        box(g, [size, size, size], [x, y, 0], '#8b8b86', { transparent: true, opacity: 0.55 }).rotation.y = y;
    });
    const marker = new THREE.Mesh(new THREE.ConeGeometry(1, 2, 4), material('#ff3b30', { emissive: '#ff3b30' }));
    marker.rotation.x = Math.PI;
    marker.position.y = 8;
    g.add(marker);
    g.userData.marker = marker;
    return g;
}

/** Ground, roads, markings, buildings, trees and the four signal poles. */
export function makeStreet(dark) {
    const g = new THREE.Group();
    const ground = dark ? '#1c1e19' : '#c9c8b4';
    const asphalt = dark ? '#2b2c2e' : '#55565a';
    const paint = dark ? '#c9c7bc' : '#f4f3ec';
    box(g, [240, 1, 240], [0, -0.55, 0], ground);
    box(g, [14, 0.1, 240], [0, 0, 0], asphalt);
    box(g, [240, 0.1, 14], [0, 0.001, 0], asphalt);

    for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const arm = new THREE.Group();
        arm.rotation.y = turn;
        for (let z = 17; z < 110; z += 7) box(arm, [0.2, 0.02, 3], [0, 0.07, z], '#e0b62f'); // centre line
        for (let x = -6; x <= 6; x += 1.5) box(arm, [0.7, 0.02, 3], [x, 0.07, 10.8], paint); // crossing
        box(arm, [6.6, 0.02, 0.5], [3.5, 0.07, 7.3], paint); // stop line, on the incoming lane
        for (const x of [-7.6, 7.6]) box(arm, [1.2, 0.3, 100], [x, 0.1, 58], dark ? '#4a4b45' : '#aaa999'); // kerb
        g.add(arm);
    }

    // a fixed layout, so the scene looks the same every time
    const blocks = [[20, 20, 12, 9], [36, 22, 10, 15], [21, 40, 14, 7], [44, 44, 16, 11], [62, 24, 9, 6]];
    const tones = dark ? ['#3a3730', '#2f3336', '#40372f'] : ['#d8d2c2', '#b9a58c', '#9fa8a6'];
    for (const [qx, qz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        blocks.forEach(([x, z, size, height], i) => {
            // low on the camera side, so no building hides a road
            const h = qz > 0 ? 2 + (i % 2) : height + (qx + 2 * qz + 3) % 4;
            box(g, [size, h, size], [qx * x, h / 2, qz * z], tones[(i + (qx > 0 ? 1 : 0)) % 3]);
            box(g, [size * 0.5, 0.8, size * 0.5], [qx * x, h + 0.4, qz * z], '#6d6b62');
        });
        for (let d = 14; d < 70; d += 11) {
            for (const [x, z] of [[qx * 11, qz * d], [qx * d, qz * 11]]) {
                if (d === 14 && z === qz * 11) continue;
                box(g, [0.4, 1.6, 0.4], [x, 0.8, z], '#5a4634');
                box(g, [2.2, 2.2, 2.2], [x, 2.6, z], dark ? '#2f4a2c' : '#5d7f45').rotation.y = d;
            }
        }
    }

    const poles = Object.fromEntries(ROADS.map((road) => [road, signalPole(road)]));
    g.add(...Object.values(poles));
    return { group: g, poles };
}
