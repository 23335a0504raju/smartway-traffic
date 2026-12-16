import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useTheme } from '../../context/ThemeContext';
import { ROADS, STOP_LINE, advance, lightFor } from '../../lib/signalSim';
import { PLACE, flashBeacons, fromCentre, makeCrash, makeStreet, makeVehicle, setLamp } from './models';

const LABELS = { north: [3.5, -28], south: [-3.5, 28], west: [-28, -3.5], east: [25, 3.5] };
const NAMES = { north: 'North', south: 'South', east: 'East', west: 'West' };

/** Draws the simulation in `simRef` and moves it forward in real time. */
const JunctionScene = ({ simRef, speed, running, onTick }) => {
    const host = useRef();
    const labels = useRef({});
    const live = useRef({ speed, running, onTick });
    const { theme } = useTheme();
    const [failed, setFailed] = useState(false);
    useEffect(() => { live.current = { speed, running, onTick }; }, [speed, running, onTick]);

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
        host.current.prepend(renderer.domElement);

        const scene = new THREE.Scene();
        const sky = new THREE.Color(dark ? '#111110' : '#e4e2d8');
        scene.background = sky;
        scene.fog = new THREE.Fog(sky, 150, 260);
        scene.add(new THREE.HemisphereLight('#ffffff', dark ? '#2a2a24' : '#8a8776', dark ? 1.3 : 2));
        const sun = new THREE.DirectionalLight('#fff2d6', dark ? 0.8 : 1.6);
        sun.position.set(40, 80, 25);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90 });
        scene.add(sun);

        const { group, poles } = makeStreet(dark);
        scene.add(group);

        const camera = new THREE.PerspectiveCamera(42, 1, 1, 600);
        camera.position.set(34, 52, 58);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.enablePan = false;
        controls.minDistance = 30;
        controls.maxDistance = 160;
        controls.maxPolarAngle = Math.PI * 0.44;

        const resize = () => {
            const { clientWidth: w, clientHeight: h } = host.current;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.fov = w < 600 ? 56 : 42;
            camera.updateProjectionMatrix();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(host.current);
        resize();

        const crash = makeCrash();
        crash.visible = false;
        scene.add(crash);

        const meshes = new Map(); // vehicle id -> model
        const point = new THREE.Vector3();
        let previous = null;
        let sinceTick = 1;
        let carry = 0;
        let shown = null;

        const draw = () => {
            const sim = simRef.current;
            if (sim !== shown) { // restarted
                meshes.forEach((mesh) => scene.remove(mesh));
                meshes.clear();
                shown = sim;
            }
            const seen = new Set();
            for (const road of ROADS) {
                setLamp(poles[road], lightFor(sim, road));
                for (const v of sim.lanes[road].vehicles) {
                    let mesh = meshes.get(v.id);
                    if (!mesh) {
                        mesh = makeVehicle(v.type, v.id, v.length);
                        mesh.rotation.y = PLACE[road].heading;
                        meshes.set(v.id, mesh);
                        scene.add(mesh);
                    }
                    const [x, z] = PLACE[road].at(fromCentre(v.s - v.length / 2));
                    mesh.position.set(x, 0, z);
                    if (v.type === 'ambulance') flashBeacons(mesh, sim.time);
                    seen.add(v.id);
                }
            }
            meshes.forEach((mesh, id) => {
                if (!seen.has(id)) {
                    scene.remove(mesh);
                    meshes.delete(id);
                }
            });
            const hit = sim.accident?.road;
            // shown once the cars that could not stop have driven clear
            crash.visible = Boolean(hit) && !sim.lanes[hit].vehicles.some((v) => v.s > STOP_LINE + 1 && v.s < STOP_LINE + 15);
            if (crash.visible) {
                const [x, z] = PLACE[hit].at(0);
                crash.position.set(x, 0, z);
                crash.userData.marker.rotation.y = performance.now() / 400;
            }
            for (const road of ROADS) {
                const [x, z] = LABELS[road];
                point.set(x, 4, z).project(camera);
                const label = labels.current[road];
                if (label) {
                    label.style.display = point.z < 1 ? '' : 'none';
                    label.style.left = `${(point.x + 1) * 50}%`;
                    label.style.top = `${(1 - point.y) * 50}%`;
                }
            }
        };

        renderer.setAnimationLoop((now) => {
            const { speed: factor, running: go, onTick: tick } = live.current;
            const elapsed = previous === null ? 0 : Math.min((now - previous) / 1000, 0.1);
            previous = now;
            if (go) {
                carry += elapsed * factor;
                const whole = Math.floor(carry * 10) / 10; // the simulation moves in 0.1 s steps
                if (whole > 0) {
                    advance(simRef.current, whole);
                    carry -= whole;
                }
            }
            sinceTick += elapsed;
            if (sinceTick > 0.25) {
                sinceTick = 0;
                tick();
            }
            controls.update();
            draw();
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
            {!failed && ROADS.map((road) => (
                <span key={road} ref={(el) => { labels.current[road] = el; }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-md border border-line bg-surface/90 px-2 py-0.5 text-[11px] font-medium">
                    {NAMES[road]}
                </span>
            ))}
        </div>
    );
};

export default JunctionScene;
