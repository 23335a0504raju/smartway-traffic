// Small pictures drawn in code: signal arrows, countdown boards and building windows.
import * as THREE from 'three';

function canvas(width, height, draw) {
    const el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    draw(el.getContext('2d'), width, height);
    const texture = new THREE.CanvasTexture(el);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

const arrows = new Map();
/** A traffic arrow on a transparent ground: 'left', 'straight' or 'right'. */
export function arrowTexture(turn, colour) {
    const key = turn + colour;
    if (!arrows.has(key)) {
        arrows.set(key, canvas(64, 64, (c) => {
            c.translate(32, 32);
            c.rotate({ left: -Math.PI / 2, straight: 0, right: Math.PI / 2 }[turn]);
            c.fillStyle = colour;
            c.beginPath();
            [[0, -26], [20, -4], [7, -4], [7, 26], [-7, 26], [-7, -4], [-20, -4]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
            c.fill();
        }));
    }
    return arrows.get(key);
}

/** A board that shows a few characters; call `write` when they change. */
export function countdownBoard() {
    const el = document.createElement('canvas');
    el.width = 128;
    el.height = 72;
    const texture = new THREE.CanvasTexture(el);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
    sprite.scale.set(3.6, 2.02, 1);
    let shown = null;
    const write = (text, colour) => {
        if (shown === text + colour) return;
        shown = text + colour;
        const c = el.getContext('2d');
        c.fillStyle = '#121210';
        c.fillRect(0, 0, 128, 72);
        c.fillStyle = colour;
        c.font = 'bold 46px ui-monospace, Consolas, monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, 64, 39);
        texture.needsUpdate = true;
    };
    return { sprite, write };
}

/** A grid of windows, repeated over a building's walls. */
export function windowTexture(wall, dark, seed) {
    return canvas(128, 128, (c) => {
        c.fillStyle = wall;
        c.fillRect(0, 0, 128, 128);
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 4; col++) {
                const lit = dark && (row * 7 + col * 5 + seed) % 6 === 0;
                c.fillStyle = lit ? '#e8c46a' : dark ? '#1a2026' : '#5f7685';
                c.fillRect(col * 32 + 7, row * 32 + 8, 18, 18);
            }
        }
    });
}
