// Shared materials and boxes for the scene.
import * as THREE from 'three';

const materials = new Map();
export function material(colour, options) {
    const key = `${colour}${JSON.stringify(options || '')}`;
    if (!materials.has(key)) materials.set(key, new THREE.MeshLambertMaterial({ color: colour, ...options }));
    return materials.get(key);
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);

export function box(group, [w, h, d], [x, y, z], colour, options) {
    const mesh = new THREE.Mesh(unitBox, material(colour, options));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = h > 0.3;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
}
