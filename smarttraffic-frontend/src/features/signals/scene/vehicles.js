// Vehicle models built in code: rounded bodies from side profiles, glass, lights and wheels.
import * as THREE from 'three';
import { box, material } from './kit';

const geometries = new Map();

/** A rounded solid from a side profile of [along, up] points, `width` across. */
function shell(group, profile, width, colour, bevel = 0.14) {
    const key = `${JSON.stringify(profile)}|${width}|${bevel}`;
    if (!geometries.has(key)) {
        const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
        const geometry = new THREE.ExtrudeGeometry(shape, {
            depth: width - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2,
        });
        geometry.rotateY(-Math.PI / 2).translate(width / 2 - bevel, 0, 0);
        geometries.set(key, geometry);
    }
    const mesh = new THREE.Mesh(geometries.get(key), material(colour));
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
}

const tyre = new THREE.CylinderGeometry(0.45, 0.45, 0.32, 16).rotateZ(Math.PI / 2);
const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.34, 10).rotateZ(Math.PI / 2);

function wheels(group, width, positions, size = 1) {
    for (const z of positions) {
        for (const x of width ? [-width / 2, width / 2] : [0]) {
            for (const [geometry, colour] of [[tyre, '#141414'], [hub, '#a7a6a0']]) {
                const mesh = new THREE.Mesh(geometry, material(colour));
                mesh.scale.setScalar(size);
                mesh.position.set(x, 0.45 * size, z);
                group.add(mesh);
            }
        }
    }
}

const glow = (colour) => [colour, { emissive: colour }];

/** Head, tail and turn lights. A vehicle's left is +x, as it faces +z. */
function lights(group, width, length, height) {
    const x = width / 2 - 0.3;
    for (const side of [-x, x]) {
        box(group, [0.4, 0.2, 0.08], [side, height, length / 2 + 0.01], ...glow('#fff1bd'));
        box(group, [0.4, 0.2, 0.08], [side, height, -length / 2 - 0.01], ...glow('#b3231b'));
    }
    const indicator = (side) => [length / 2 - 0.15, -length / 2 + 0.15].map((z) => {
        const lamp = box(group, [0.14, 0.28, 0.34], [side * (width / 2 + 0.03), height, z], ...glow('#ff9d00'));
        lamp.visible = false;
        return lamp;
    });
    group.userData.blinkers = { left: indicator(1), right: indicator(-1) };
}

const CAR_COLORS = ['#e8e6df', '#b9b7b0', '#3b3d40', '#8c2f28', '#2c4a63', '#d9a521', '#55664a'];
const GLASS = '#1f2d36';

/** A vehicle facing +z, centred on the ground. */
export function makeVehicle(type, id, length) {
    const g = new THREE.Group();
    const colour = CAR_COLORS[id % CAR_COLORS.length];
    const h = length / 2;
    if (type === 'bike') {
        shell(g, [[-0.8, 0.6], [0.7, 0.6], [0.75, 0.95], [0.1, 1.1], [-0.7, 0.95]], 0.45, colour, 0.08);
        shell(g, [[-0.4, 1.05], [0.15, 1.05], [0.3, 1.85], [-0.2, 1.9]], 0.55, '#2f2f2d', 0.12);
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), material('#d9a521'));
        helmet.position.set(0, 2.12, 0.1);
        g.add(helmet);
        wheels(g, 0, [-0.72, 0.72], 0.85);
        lights(g, 0.5, 1.7, 0.9);
    } else if (type === 'bus') {
        shell(g, [[-h, 0.6], [h, 0.6], [h, 2], [h - 0.35, 3.2], [-h, 3.2]], 2.6, '#c4552d', 0.2);
        box(g, [2.66, 0.85, length - 1.3], [0, 2.3, -0.2], GLASS);
        box(g, [2.3, 1.2, 0.1], [0, 2.3, h - 0.06], GLASS);
        for (let z = -h + 1.6; z < h - 1; z += 1.6) box(g, [2.68, 0.86, 0.12], [0, 2.3, z], '#c4552d');
        box(g, [2, 0.25, length * 0.4], [0, 3.34, -0.5], '#e8e6df');
        wheels(g, 2.45, [-h + 1.8, h - 1.8], 1.15);
        lights(g, 2.6, length, 1.05);
    } else if (type === 'truck') {
        shell(g, [[h - 2.3, 0.7], [h, 0.7], [h, 1.8], [h - 0.45, 3], [h - 2.3, 3]], 2.5, colour, 0.18);
        box(g, [2.54, 0.75, 0.9], [0, 2.35, h - 0.9], GLASS);
        shell(g, [[-h, 1], [h - 2.6, 1], [h - 2.6, 3.35], [-h, 3.35]], 2.65, '#b7b5ab', 0.1);
        box(g, [2.2, 0.3, length - 0.6], [0, 0.85, 0], '#2b2b28');
        wheels(g, 2.4, [-h + 1.1, -h + 2.5, h - 1.1], 1.15);
        lights(g, 2.5, length, 1.05);
    } else if (type === 'ambulance') {
        shell(g, [[-h, 0.55], [h, 0.55], [h, 1.45], [h - 0.9, 1.75], [h - 1.4, 2.75], [-h, 2.75]], 2.35, '#f4f3ee', 0.2);
        box(g, [2.4, 0.6, 0.85], [0, 2.05, h - 1.5], GLASS);
        box(g, [2.4, 0.36, length - 0.5], [0, 1.25, 0], '#c0231b');
        for (const x of [-1.2, 1.2]) {
            box(g, [0.04, 0.9, 0.28], [x, 2.05, -0.9], '#c0231b');
            box(g, [0.04, 0.28, 0.9], [x, 2.05, -0.9], '#c0231b');
        }
        g.userData.beacons = [-0.55, 0.55].map((x) => box(g, [0.75, 0.32, 0.5], [x, 2.92, 0.3], '#20242a'));
        wheels(g, 2.2, [-h + 1.1, h - 1.1]);
        lights(g, 2.35, length, 0.95);
    } else {
        shell(g, [[-h, 0.45], [h, 0.45], [h, 0.95], [h - 0.9, 1.15], [-h + 0.5, 1.2], [-h, 1.05]], 2, colour, 0.2);
        shell(g, [[-h + 0.8, 1.15], [h - 1.4, 1.12], [h - 2.1, 1.85], [-h + 1.35, 1.87]], 1.82, GLASS, 0.12);
        shell(g, [[-h + 1.3, 1.82], [h - 2.15, 1.8], [h - 2.35, 1.98], [-h + 1.5, 2]], 1.7, colour, 0.08);
        wheels(g, 1.9, [-h + 0.95, h - 0.95]);
        lights(g, 2, length, 0.8);
    }
    return g;
}

export function flashBeacons(group, time) {
    const on = Math.floor(time * 4) % 2;
    group.userData.beacons?.forEach((light, i) => {
        light.material = material(...glow(i === on ? '#2f7bff' : '#c0231b'));
    });
}

/** The amber lamps of a vehicle about to turn, or turning. */
export function blink(group, side, time) {
    const on = Math.floor(time * 3) % 2 === 0;
    for (const [name, lamps] of Object.entries(group.userData.blinkers || {})) {
        lamps.forEach((lamp) => { lamp.visible = on && name === side; });
    }
}
