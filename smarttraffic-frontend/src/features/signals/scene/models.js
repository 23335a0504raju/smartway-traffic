// The street: ground, roads, markings, pavements, buildings, trees, signals and the
// things drawn on top of the road to show what is going on.
import * as THREE from 'three';
import { ROADS, STOP_LINE } from '../sim/signalSim';
import { box, material } from './kit';
import { poseAt } from './path';
import { arrowTexture, countdownBoard, windowTexture } from './textures';
import { makeVehicle } from './vehicles';

const LAMPS = { red: '#ff3b30', yellow: '#ffb020', green: '#35d04f' };
const TURNS = ['left', 'straight', 'right'];

function signalPole(road) {
    const g = new THREE.Group();
    box(g, [0.3, 5.4, 0.3], [0, 2.7, 0], '#2b2b28');
    box(g, [1.1, 2.8, 0.8], [0, 6.7, 0], '#161614');
    const lamps = Object.fromEntries(Object.keys(LAMPS).map((name, i) => {
        const faces = [-0.42, 0.42].map((z) => {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), material('#333330'));
            lamp.position.set(0, 7.55 - i * 0.85, z);
            g.add(lamp);
            return lamp;
        });
        return [name, faces];
    }));
    // the arrows under the lamps: the driver's left is +x here
    box(g, [2.9, 1.05, 0.5], [0, 4.8, 0], '#161614');
    const arrows = Object.fromEntries(TURNS.map((turn, i) => {
        const arrow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ transparent: true }));
        arrow.position.set((1 - i) * 0.92, 4.8, -0.27);
        arrow.rotation.y = Math.PI;
        g.add(arrow);
        return [turn, arrow];
    }));
    const board = countdownBoard();
    board.sprite.position.set(0, 9.4, 0);
    g.add(board.sprite);
    // beside the lane, at the stop line, facing the traffic
    const [x, z, heading] = poseAt(road, 'straight', STOP_LINE - 1);
    g.position.set(x + Math.cos(heading) * 5.6, 0, z - Math.sin(heading) * 5.6);
    g.rotation.y = heading;
    g.scale.setScalar(1.15);
    g.userData = { lamps, arrows, board };
    return g;
}

/** Lamps, arrows and countdown. `turns` lists the ways this road may go on green. */
export function showSignal(pole, colour, turns, text) {
    const { lamps, arrows, board } = pole.userData;
    for (const [name, faces] of Object.entries(lamps)) {
        const lit = name === colour;
        const look = material(lit ? LAMPS[name] : '#333330', lit ? { emissive: LAMPS[name] } : undefined);
        faces.forEach((lamp) => { lamp.material = look; });
    }
    for (const [turn, arrow] of Object.entries(arrows)) {
        const lit = colour === 'green' && turns.includes(turn);
        arrow.material.map = arrowTexture(turn, lit ? LAMPS.green : '#3a3a36');
        arrow.visible = turns.includes(turn);
    }
    board.sprite.visible = text !== null;
    if (text !== null) board.write(text, LAMPS[colour]);
}

function flat(width, colour, opacity) {
    const geometry = new THREE.PlaneGeometry(width, 1).rotateX(-Math.PI / 2);
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }));
}

/** Lays a strip on a road's lane between two distances along it. */
export function layStrip(mesh, road, from, to) {
    const [x, z, heading] = poseAt(road, 'straight', (from + to) / 2);
    mesh.position.set(x, mesh.position.y, z);
    mesh.rotation.y = heading;
    mesh.scale.z = Math.max(0.01, to - from);
}

/** For each road: a queue shading, an ambulance path and a closure with barriers. */
export function makeOverlays() {
    const group = new THREE.Group();
    const roads = Object.fromEntries(ROADS.map((road) => {
        const queue = flat(6.2, '#ffb020', 0.3);
        queue.position.y = 0.09;
        const priority = flat(5, '#35d04f', 0.45);
        priority.position.y = 0.11;
        const closure = new THREE.Group();
        const shade = flat(6.6, '#ff3b30', 0.35);
        shade.position.set(0, 0.1, -17);
        shade.scale.z = 34;
        closure.add(shade);
        [-2.7, -1.35, 0, 1.35, 2.7].forEach((x, i) => {
            box(closure, [1.1, 0.55, 0.25], [x, 0.8, -1], i % 2 ? '#f4f3ee' : '#d8342a');
            box(closure, [0.14, 0.55, 0.14], [x, 0.28, -1], '#2b2b28');
        });
        const [x, z, heading] = poseAt(road, 'straight', STOP_LINE);
        closure.position.set(x, 0, z);
        closure.rotation.y = heading;
        for (const item of [queue, priority, closure]) {
            item.visible = false;
            group.add(item);
        }
        return [road, { queue, priority, closure }];
    }));
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.4, 4.2, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#35d04f', transparent: true, depthWrite: false }),
    );
    ring.position.y = 0.13;
    ring.visible = false;
    group.add(ring);
    return { group, roads, ring };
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
    const smoke = [[0, 2.6, 0.8], [0.4, 3.9, 1.1], [-0.2, 5.4, 1.4]].map(([x, y, size]) => {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), material('#8b8b86', { transparent: true, opacity: 0.5 }));
        puff.position.set(x, y, 0);
        g.add(puff);
        return puff;
    });
    const marker = new THREE.Mesh(new THREE.ConeGeometry(1, 2, 4), material('#ff3b30', { emissive: '#ff3b30' }));
    marker.rotation.x = Math.PI;
    marker.position.y = 8.6;
    g.add(marker);
    g.userData = { marker, smoke };
    return g;
}

/** People on the pavements. Decoration only: they never cross, so they affect nothing. */
export function makeWalkers() {
    const group = new THREE.Group();
    const shirts = ['#8c2f28', '#2c4a63', '#d9a521', '#55664a', '#e8e6df'];
    const walkers = Array.from({ length: 16 }, (_, i) => {
        const person = new THREE.Group();
        box(person, [0.45, 0.9, 0.3], [0, 1.15, 0], shirts[i % shirts.length]);
        box(person, [0.34, 0.6, 0.25], [0, 0.45, 0], '#2f2f2d');
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), material('#b98a68'));
        head.position.y = 1.85;
        person.add(head);
        group.add(person);
        return { person, arm: i % 4, side: i % 8 < 4 ? 1 : -1, offset: (i * 13.7) % 55, pace: 1 + (i % 3) * 0.25 };
    });
    const update = (time) => {
        for (const w of walkers) {
            const along = 12 + ((w.offset + time * w.pace) % 55);
            const turn = w.arm * (Math.PI / 2);
            const x = w.side * 8.8;
            w.person.position.set(x * Math.cos(turn) + along * Math.sin(turn), 0.25, -x * Math.sin(turn) + along * Math.cos(turn));
            w.person.rotation.y = turn;
        }
    };
    return { group, update };
}

function building(g, [x, z, size, height], wall, dark, seed) {
    const sides = windowTexture(wall, dark, seed);
    sides.wrapS = sides.wrapT = THREE.RepeatWrapping;
    sides.repeat.set(Math.max(1, Math.round(size / 8)), Math.max(1, Math.round(height / 8)));
    const skin = new THREE.MeshLambertMaterial({ map: sides });
    const roof = material('#6d6b62');
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, height, size), [skin, skin, roof, roof, skin, skin]);
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    box(g, [size + 0.4, 0.3, size + 0.4], [x, height + 0.15, z], '#57554d');
    box(g, [size * 0.35, 1, size * 0.35], [x + size * 0.12, height + 0.8, z - size * 0.1], '#6d6b62');
}

function tree(g, x, z, dark, scale) {
    box(g, [0.4, 1.8, 0.4], [x, 0.9, z], '#5a4634');
    [[0, 2.6, 1.35], [0.35, 3.5, 0.95]].forEach(([dx, y, radius]) => {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * scale, 0), material(dark ? '#2f4a2c' : '#5d7f45'));
        crown.position.set(x + dx, y, z);
        crown.castShadow = true;
        g.add(crown);
    });
}

function streetLamp(g, x, z, dark) {
    const inward = x - Math.sign(x) * 0.7;
    box(g, [0.18, 6.4, 0.18], [x, 3.2, z], '#3a3a36');
    box(g, [0.9, 0.18, 0.4], [x - Math.sign(x) * 0.45, 6.4, z], '#3a3a36');
    box(g, [0.5, 0.1, 0.3], [inward, 6.28, z], '#ffe6a3', dark ? { emissive: '#ffd870' } : undefined);
}

export function makeStreet(dark) {
    const g = new THREE.Group();
    const ground = dark ? '#2c3027' : '#c9c8b4';
    const asphalt = dark ? '#3b3d41' : '#55565a';
    const paint = dark ? '#c9c7bc' : '#f4f3ec';
    box(g, [240, 1, 240], [0, -0.55, 0], ground);
    box(g, [14, 0.1, 240], [0, 0, 0], asphalt);
    box(g, [240, 0.1, 14], [0, 0.001, 0], asphalt);

    for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const arm = new THREE.Group();
        arm.rotation.y = turn;
        for (let z = 17; z < 110; z += 7) box(arm, [0.2, 0.02, 3], [0, 0.07, z], '#e0b62f'); // centre line
        for (const x of [-6.7, 6.7]) box(arm, [0.14, 0.02, 100], [x, 0.065, 62], paint); // edge lines
        for (let x = -6; x <= 6; x += 1.5) box(arm, [0.7, 0.02, 3], [x, 0.07, 10.8], paint); // crossing
        for (const x of [-9, 9]) {
            box(arm, [3.6, 0.22, 100], [x, 0.11, 58], dark ? '#3c3d38' : '#b5b4a6'); // pavement
            box(arm, [0.25, 0.3, 100], [x - Math.sign(x) * 1.9, 0.15, 58], dark ? '#66675f' : '#8f8e81'); // kerb
        }
        streetLamp(arm, 10.4, 26, dark);
        streetLamp(arm, -10.4, 52, dark);
        g.add(arm);
    }

    // stop lines and lane arrows, on the incoming half of each road
    const laneArrows = [];
    for (const road of ROADS) {
        const [sx, sz, heading] = poseAt(road, 'straight', STOP_LINE - 0.4);
        box(g, [6.6, 0.02, 0.5], [sx, 0.075, sz], paint).rotation.y = heading;
        const [x, z] = poseAt(road, 'straight', STOP_LINE - 8);
        TURNS.forEach((turn, i) => {
            const geometry = new THREE.PlaneGeometry(1.7, 3).rotateX(-Math.PI / 2);
            const mark = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: arrowTexture(turn, paint), transparent: true, depthWrite: false }));
            mark.rotation.y = heading + Math.PI;
            const across = (1 - i) * 2; // the driver's left is +x of the heading
            mark.position.set(x + Math.cos(heading) * across, 0.08, z - Math.sin(heading) * across);
            g.add(mark);
            laneArrows.push({ mark, turn });
        });
    }

    // a fixed layout, so the scene looks the same every time
    const blocks = [[22, 22, 12, 9], [38, 23, 10, 15], [23, 41, 14, 7], [45, 45, 16, 11], [63, 25, 9, 6]];
    const tones = dark ? ['#565145', '#454c52', '#5c4e42'] : ['#d8d2c2', '#b9a58c', '#9fa8a6'];
    for (const [qx, qz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        blocks.forEach(([x, z, size, height], i) => {
            // low on the camera side, so no building hides a road
            const h = qz > 0 ? 2.5 + (i % 2) : height + (qx + 2 * qz + 3) % 4;
            building(g, [qx * x, qz * z, size, h], tones[(i + (qx > 0 ? 1 : 0)) % 3], dark, i + qx + 3 * qz + 5);
        });
        for (let d = 14; d < 70; d += 11) {
            tree(g, qx * 12.6, qz * d, dark, 1);
            if (d > 14) tree(g, qx * d, qz * 12.6, dark, 0.85);
        }
    }

    const poles = Object.fromEntries(ROADS.map((road) => [road, signalPole(road)]));
    g.add(...Object.values(poles));
    // only the ways vehicles may go in this phasing are painted
    const showLaneArrows = (turns) => laneArrows.forEach(({ mark, turn }) => { mark.visible = turns.includes(turn); });
    return { group: g, poles, showLaneArrows };
}
