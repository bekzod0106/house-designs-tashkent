// Trees, clipped shrubs and grass as clusters of alpha cards (instanced, one draw call each).
import * as THREE from 'three';

let seed = 1;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const between = (a, b) => a + (b - a) * random();

const loader = new THREE.TextureLoader();
const card = (name) => {
  const map = loader.load(`textures/${name}.webp`);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
};
let shared;
function resources() {
  if (shared) return shared;
  const make = (map) => new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide });
  const plane = new THREE.PlaneGeometry(1, 1);
  const blade = new THREE.PlaneGeometry(1, 1);
  blade.translate(0, 0.5, 0);
  shared = { leaf: make(card('leaves')), grass: make(card('blades')), bark: new THREE.MeshLambertMaterial({ color: '#5b4636' }), plane, blade };
  for (const item of Object.values(shared)) item.userData.shared = true;
  return shared;
}

function cloud(geometry, material, list, shadow) {
  const mesh = new THREE.InstancedMesh(geometry, material, list.length);
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  list.forEach(({ position, normal, size, hue, light, upright }, i) => {
    dummy.position.copy(position);
    if (upright) dummy.rotation.set(between(-0.2, 0.2), between(0, 6.28), between(-0.2, 0.2));
    else {
      dummy.lookAt(position.clone().add(normal));
      dummy.rotateX(between(-0.7, 0.7));
      dummy.rotateY(between(-0.7, 0.7));
      dummy.rotateZ(between(0, 6.28));
    }
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, colour.setHSL(hue, between(0.4, 0.55), light));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

/* Random points on the triangles of a mesh, in world space, `density` per square metre. */
function scatter(mesh, density, accept, visit) {
  const position = mesh.geometry.attributes.position;
  const index = mesh.geometry.index;
  const [a, b, c, normal, ab] = Array.from({ length: 5 }, () => new THREE.Vector3());
  let carry = 0;
  for (let i = 0; i < (index ? index.count : position.count); i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
    normal.subVectors(c, b).cross(ab.subVectors(a, b));
    const area = normal.length() / 2;
    normal.normalize();
    if (!accept(normal)) continue;
    for (carry += area * density; carry >= 1; carry -= 1) {
      let u = random();
      let v = random();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const point = a.clone().addScaledVector(ab.subVectors(b, a), u);
      point.addScaledVector(ab.subVectors(c, a), v);
      visit(point, normal.clone());
    }
  }
}

/* Adds leaves over the dark cores of hedges and cones, and tufts on the lawns. */
export function plantLayer(layer) {
  seed = 11;
  const { leaf, grass, plane, blade } = resources();
  const leaves = [];
  const tufts = [];
  layer.traverse((node) => {
    if (!node.isMesh || node.isInstancedMesh) return;
    const name = node.material.name;
    if (/foliage_core/.test(name)) {
      scatter(node, 150, (n) => n.y > -0.6, (point, normal) => leaves.push({
        position: point.addScaledVector(normal, between(0, 0.05)), normal, size: between(0.13, 0.22),
        hue: between(0.24, 0.3), light: between(0.16, 0.3),
      }));
    } else if (/web_lawn/.test(name)) {
      scatter(node, 45, (n) => n.y > 0.9, (position) => tufts.push({
        position, size: between(0.08, 0.15), hue: between(0.21, 0.27), light: between(0.28, 0.42), upright: true,
      }));
    }
  });
  if (leaves.length) layer.add(cloud(plane, leaf, leaves, true));
  if (tufts.length) layer.add(cloud(blade, grass, tufts, false));
}

/* Street and garden trees at [x, y (world), height]. */
export function trees(list) {
  seed = 29;
  const { leaf, bark, plane } = resources();
  const group = new THREE.Group();
  const leaves = [];
  for (const [x, y, height] of list) {
    const base = new THREE.Vector3(x, 0, -y);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.018, height * 0.035, height * 0.55, 7), bark);
    trunk.position.copy(base).y = height * 0.275;
    trunk.castShadow = true;
    group.add(trunk);
    for (let clump = 0; clump < 7; clump++) {
      const centre = base.clone().add(new THREE.Vector3(between(-0.22, 0.22) * height, between(0.55, 0.9) * height, between(-0.22, 0.22) * height));
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 1, 5), bark);
      const from = base.clone().setY(height * 0.45);
      branch.position.lerpVectors(from, centre, 0.5);
      branch.scale.y = from.distanceTo(centre);
      branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), centre.clone().sub(from).normalize());
      group.add(branch);
      const tone = between(0.2, 0.3);
      for (let i = 0; i < 150; i++) {
        const normal = new THREE.Vector3(between(-1, 1), between(-1, 1), between(-1, 1)).normalize();
        leaves.push({
          position: centre.clone().addScaledVector(normal, height * 0.15 * Math.cbrt(random())), normal,
          size: height * between(0.055, 0.085), hue: between(0.23, 0.29), light: tone + between(-0.04, 0.05),
        });
      }
    }
  }
  group.add(cloud(plane, leaf, leaves, true));
  return group;
}
