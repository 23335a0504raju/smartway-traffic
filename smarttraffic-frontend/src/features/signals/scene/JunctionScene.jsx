import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useTheme } from '../../../shared/ThemeContext';
import { ALL_RED, CONTROLLERS, ROADS, STOP_LINE, YELLOW, activePlan, advance, lightFor, observe, priorityPhase } from '../sim/signalSim';
import { layStrip, makeCrash, makeOverlays, makeStreet, makeWalkers, showSignal } from './models';
import { poseAt } from './path';
import { blink, flashBeacons, makeVehicle } from './vehicles';

const LABELS = { north: [3.5, -27], south: [-3.5, 29], west: [-29, -3.5], east: [27, 3.5] };
const NAMES = { north: 'North', south: 'South', east: 'East', west: 'West' };
const PHASE_NAMES = { NS: 'North and South', EW: 'East and West', ...NAMES };
const DOT = { red: '#ff3b30', yellow: '#ffb020', green: '#35d04f' };
const VIEWS = [['overview', 'Overview'], ['top', 'Top'], ['follow', 'Follow ambulance']];
const CAMERA = { overview: [[34, 52, 58], [0, 0, 0]], top: [[0, 108, 0.1], [0, 0, 0]] };
const ARROWS = { left: '←', straight: '↑', right: '→' };

/** What the boards say about the green or change in progress. */
function reading(sim) {
    const { signal } = sim;
    const limit = signal.stage === 'yellow' ? YELLOW : signal.stage === 'allred' ? ALL_RED : activePlan(sim)?.[signal.phase];
    // a queue-based green has no set length, so it counts up instead
    const up = limit === undefined;
    return { up, seconds: up ? Math.floor(signal.elapsed) : Math.max(0, Math.ceil(limit - signal.elapsed)) };
}

/** Draws the simulation in `simRef` and moves it forward in real time. */
const JunctionScene = ({ simRef, speed, running, onTick }) => {
    const host = useRef();
    const labels = useRef({});
    const board = useRef();
    const live = useRef({ speed, running, onTick });
    const { theme } = useTheme();
    const [failed, setFailed] = useState(false);
    const [view, setView] = useState('overview');
    const camera3d = useRef({ name: 'overview', changed: false });
    useEffect(() => { live.current = { speed, running, onTick }; }, [speed, running, onTick]);

    const chooseView = (name) => {
        setView(name);
        camera3d.current = { name, changed: true };
    };

    useEffect(() => {
        const dark = theme === 'dark';
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true });
        } catch {
            setFailed(true);
            return undefined;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        host.current.prepend(renderer.domElement);

        const scene = new THREE.Scene();
        const sky = new THREE.Color(dark ? '#1b2027' : '#e4e2d8');
        scene.background = sky;
        scene.fog = new THREE.Fog(sky, 150, 260);
        scene.add(new THREE.HemisphereLight('#ffffff', dark ? '#4a4a40' : '#8a8776', dark ? 2.1 : 2));
        const sun = new THREE.DirectionalLight('#fff2d6', dark ? 1.3 : 1.6);
        sun.position.set(40, 80, 25);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90 });
        scene.add(sun);

        const { group, poles, showLaneArrows } = makeStreet(dark);
        const overlays = makeOverlays();
        const walkers = makeWalkers();
        const crash = makeCrash();
        crash.visible = false;
        scene.add(group, overlays.group, walkers.group, crash);

        const camera = new THREE.PerspectiveCamera(42, 1, 1, 600);
        camera.position.set(...CAMERA.overview[0]);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.enablePan = false;
        controls.minDistance = 24;
        controls.maxDistance = 170;
        controls.maxPolarAngle = Math.PI * 0.44;

        const resize = () => {
            const { clientWidth: w, clientHeight: h } = host.current;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.fov = w < 600 ? 64 : 42;
            camera.updateProjectionMatrix();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(host.current);
        resize();

        const meshes = new Map(); // vehicle id -> model
        const point = new THREE.Vector3();
        const goal = new THREE.Vector3();
        let followed = null; // the ambulance on screen
        let previous = null;
        let sinceTick = 1;
        let carry = 0;
        let shown = null;
        let clock = 0;

        const drawVehicles = (sim) => {
            const seen = new Set();
            followed = null;
            for (const road of ROADS) {
                for (const v of sim.lanes[road].vehicles) {
                    let mesh = meshes.get(v.id);
                    if (!mesh) {
                        mesh = makeVehicle(v.type, v.id, v.length);
                        meshes.set(v.id, mesh);
                        scene.add(mesh);
                    }
                    const [x, z, heading] = poseAt(road, v.turn, v.s - v.length / 2);
                    mesh.position.set(x, 0, z);
                    mesh.rotation.y = heading;
                    const signalling = v.turn !== 'straight' && v.s > STOP_LINE - 35 && v.s < STOP_LINE + 24;
                    blink(mesh, signalling ? v.turn : null, sim.time);
                    if (v.type === 'ambulance') {
                        flashBeacons(mesh, sim.time);
                        followed = followed || { mesh, road };
                    }
                    seen.add(v.id);
                }
            }
            meshes.forEach((mesh, id) => {
                if (!seen.has(id)) {
                    scene.remove(mesh);
                    meshes.delete(id);
                }
            });
        };

        const drawState = (sim) => {
            const now = reading(sim);
            const { phasing } = sim;
            const { stage, phase } = sim.signal;
            const turns = phasing.turns ? ['left', 'straight', 'right'] : ['straight'];
            const roads = observe(sim).roads;
            const blocked = sim.accident?.road;
            showLaneArrows(turns);
            for (const road of ROADS) {
                const light = lightFor(sim, road);
                showSignal(poles[road], light, turns, light === 'red' || !phasing.roads[phase].includes(road) ? null : String(now.seconds));

                const lane = sim.lanes[road];
                const standing = lane.vehicles.filter((v) => v.s <= STOP_LINE + 1 && v.v < 2);
                const { queue, priority, closure } = overlays.roads[road];
                queue.visible = standing.length > 0 && blocked !== road;
                if (queue.visible) {
                    layStrip(queue, road, Math.min(...standing.map((v) => v.s - v.length)), STOP_LINE - 1);
                    queue.material.color.set(roads[road].queue > 12 ? DOT.red : roads[road].queue > 4 ? DOT.yellow : DOT.green);
                }
                const ambulance = lane.vehicles.find((v) => v.type === 'ambulance' && v.s < STOP_LINE - 2);
                priority.visible = Boolean(ambulance) && blocked !== road;
                if (priority.visible) layStrip(priority, road, ambulance.s, STOP_LINE - 1);
                closure.visible = blocked === road;

                const label = labels.current[road];
                if (label) {
                    const coming = lane.vehicles.filter((v) => v.s <= STOP_LINE).concat(lane.waiting);
                    const ways = phasing.turns ? turns.map((t) => `${ARROWS[t]} ${coming.filter((v) => v.turn === t).length}`).join('  ') : '';
                    label.querySelector('[data-dot]').style.background = DOT[light];
                    label.querySelector('[data-info]').textContent = blocked === road ? 'Road closed' : `${roads[road].queue} standing · ${sim.planFlows[road]}/h`;
                    label.querySelector('[data-ways]').textContent = blocked === road ? '' : ways;
                }
            }
            if (board.current) {
                const note = [priorityPhase(sim) && 'Ambulance priority', blocked && `Accident on ${NAMES[blocked]} road`,
                    camera3d.current.name === 'follow' && !followed && 'No ambulance to follow: send one'];
                board.current.querySelector('[data-controller]').textContent = `${CONTROLLERS[sim.controller].label} · ${phasing.label.toLowerCase()}`;
                board.current.querySelector('[data-phase]').textContent = stage === 'allred' ? 'All red' : `${PHASE_NAMES[phase]}: ${stage}`;
                board.current.querySelector('[data-time]').textContent = stage === 'allred' ? '' : `${now.seconds}s ${now.up ? 'so far' : 'left'}`;
                board.current.querySelector('[data-note]').textContent = note.filter(Boolean).join(' · ');
            }
        };

        const moveCamera = () => {
            const { name, changed } = camera3d.current;
            if (name === 'follow') {
                // back to the whole junction while there is nothing to follow
                if (followed) {
                    const [, , heading] = poseAt(followed.road, 'straight', 0);
                    const at = followed.mesh.position;
                    controls.target.lerp(at, 0.08);
                    camera.position.lerp(goal.set(at.x - Math.sin(heading) * 30, 20, at.z - Math.cos(heading) * 30), 0.05);
                } else {
                    controls.target.lerp(goal.set(0, 0, 0), 0.05);
                    camera.position.lerp(goal.set(...CAMERA.overview[0]), 0.03);
                }
            } else if (changed) {
                camera.position.set(...CAMERA[name][0]);
                controls.target.set(...CAMERA[name][1]);
                camera3d.current.changed = false;
            }
        };

        const placeLabels = () => {
            for (const road of ROADS) {
                const label = labels.current[road];
                if (!label) continue;
                const [x, z] = LABELS[road];
                point.set(x, 4, z).project(camera);
                label.style.display = point.z < 1 && Math.abs(point.x) < 1.1 && Math.abs(point.y) < 1.1 ? '' : 'none';
                const { clientWidth: w, clientHeight: h } = host.current;
                const halfW = label.offsetWidth / 2 + 6;
                const halfH = label.offsetHeight / 2 + 6;
                label.style.left = `${Math.min(w - halfW, Math.max(halfW, ((point.x + 1) / 2) * w))}px`;
                label.style.top = `${Math.min(h - halfH, Math.max(halfH, ((1 - point.y) / 2) * h))}px`;
            }
        };

        renderer.setAnimationLoop((now) => {
            const { speed: factor, running: go, onTick: tick } = live.current;
            const elapsed = previous === null ? 0 : Math.min((now - previous) / 1000, 0.1);
            previous = now;
            if (go) {
                clock += elapsed;
                carry += elapsed * factor;
                const whole = Math.floor(carry * 10) / 10; // the simulation moves in 0.1 s steps
                if (whole > 0) {
                    advance(simRef.current, whole);
                    carry -= whole;
                }
            }
            const sim = simRef.current;
            const restarted = sim !== shown;
            if (restarted) {
                meshes.forEach((mesh) => scene.remove(mesh));
                meshes.clear();
                shown = sim;
            }
            drawVehicles(sim);
            sinceTick += elapsed;
            if (sinceTick > 0.2 || restarted) {
                sinceTick = 0;
                drawState(sim);
                tick();
            }
            overlays.ring.visible = Boolean(followed);
            if (followed) {
                overlays.ring.position.x = followed.mesh.position.x;
                overlays.ring.position.z = followed.mesh.position.z;
                overlays.ring.scale.setScalar(1 + 0.12 * Math.sin(now / 150));
            }
            const hit = sim.accident?.road;
            // shown once the cars that could not stop have driven clear
            crash.visible = Boolean(hit) && !sim.lanes[hit].vehicles.some((v) => v.s > STOP_LINE + 1 && v.s < STOP_LINE + 15);
            if (crash.visible) {
                const [x, z] = poseAt(hit, 'straight', STOP_LINE + 7);
                crash.position.set(x, 0, z);
                crash.userData.marker.rotation.y = now / 400;
                crash.userData.smoke.forEach((puff, i) => puff.scale.setScalar(1 + 0.15 * Math.sin(now / 300 + i * 2)));
            }
            walkers.update(clock);
            moveCamera();
            controls.update();
            placeLabels();
            renderer.render(scene, camera);
        });

        return () => {
            renderer.setAnimationLoop(null);
            observer.disconnect();
            controls.dispose();
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, [theme, simRef]);

    return (
        <div ref={host} className="relative h-full w-full overflow-hidden [&>canvas]:h-full [&>canvas]:w-full">
            {failed && <p className="p-6 text-sm text-muted">This browser cannot show 3D graphics. The numbers beside it still work.</p>}
            {!failed && (
                <>
                    {ROADS.map((road) => (
                        <div key={road} ref={(el) => { labels.current[road] = el; }}
                            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-pre rounded-md border border-line bg-surface/90 px-2 py-1 text-[11px] leading-tight">
                            <div className="flex items-center gap-1.5 font-semibold"><span data-dot className="h-2 w-2 rounded-full" />{NAMES[road]}</div>
                            <div data-info className="tabular-nums text-muted" />
                            <div data-ways className="tabular-nums" />
                        </div>
                    ))}
                    <div ref={board} className="pointer-events-none absolute left-3 top-3 max-w-[75%] rounded-lg border border-line bg-surface/90 px-3 py-2">
                        <div data-controller className="text-[11px] text-muted" />
                        <div className="flex items-baseline gap-2"><span data-phase className="text-sm font-semibold" /><span data-time className="text-xs tabular-nums text-muted" /></div>
                        <div data-note className="text-xs font-medium text-danger" />
                    </div>
                    <div className="absolute bottom-3 right-3 flex gap-1 rounded-lg border border-line bg-surface/90 p-1">
                        {VIEWS.map(([id, label]) => (
                            <button key={id} type="button" aria-pressed={view === id} onClick={() => chooseView(id)}
                                className={`rounded-md px-2.5 py-1 text-xs font-medium ${view === id ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'}`}>{label}</button>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

export default JunctionScene;
