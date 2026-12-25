import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { dress, tint } from './materials3d.js';
import { plantLayer, trees } from './foliage3d.js';

// Positions are in three.js space: plan (x, y, height) becomes (x, height, -y).
const FOV = 32;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const DOOR = new THREE.Vector3(7.9, 2.0, -11.0); // entrance door (spec opening d_entrance)
const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));

export function createViewer(host, { door, labels }) {
  const small = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // neutral mapping keeps the material colours: white stone stays white
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  // presented like an architect's model: a soft sky that turns into the page colour
  const page = getComputedStyle(document.documentElement).getPropertyValue('--page').trim() || '#f7f4ee';
  const canvasTexture = (width, height, paintOn) => {
    const sheet = Object.assign(document.createElement('canvas'), { width, height });
    paintOn(sheet.getContext('2d'));
    const map = new THREE.CanvasTexture(sheet);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  scene.background = canvasTexture(2, 256, (paint) => {
    const gradient = paint.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#bccbda');
    gradient.addColorStop(0.6, page);
    gradient.addColorStop(1, page);
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 2, 256);
  });

  const base = new THREE.Group();
  const slab = (x0, x1, y0, y1, top, depth, colour) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, depth, y1 - y0), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.95 }));
    mesh.position.set((x0 + x1) / 2, top - depth / 2, -(y0 + y1) / 2);
    mesh.receiveShadow = true;
    base.add(mesh);
  };
  slab(-0.4, 16.2, 0, 25.3, -0.02, 0.45, '#d8d1c4'); // plot plinth
  slab(-3.5, 19.3, -2.6, 0, 0.04, 0.45, '#c9c2b5'); // pavement strip
  const fade = canvasTexture(256, 256, (paint) => {
    const gradient = paint.createRadialGradient(128, 128, 20, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(214, 207, 194, 1)');
    gradient.addColorStop(0.45, 'rgba(226, 220, 209, 0.85)');
    gradient.addColorStop(1, 'rgba(247, 244, 238, 0)');
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 256, 256);
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90),
    new THREE.MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, toneMapped: false }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(7.9, -0.48, -11);
  base.add(ground);
  scene.add(base);

  const fill = new THREE.HemisphereLight('#e8efff', '#c4ad8c', 1.25);
  scene.add(fill);
  // soft bounce on the side the sun does not reach
  const back = new THREE.DirectionalLight('#dbe6f5', 0.55);
  back.position.set(-30, 18, 6);
  back.target.position.set(7.9, 0, -12);
  scene.add(back, back.target);
  const loadSky = () => new HDRLoader().load('env/sky.hdr', (hdr) => {
    const generator = new THREE.PMREMGenerator(renderer);
    scene.environment = generator.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 0.85;
    hdr.dispose();
    generator.dispose();
    draw();
  });
  loadSky();
  // phones drop the picture of a page left in the background; the sky light must be made again
  canvas.addEventListener('webglcontextrestored', loadSky);

  // low warm sun from azimuth 290, as in the renders
  const sun = new THREE.DirectionalLight('#ffe8cf', 2.6);
  sun.target.position.set(7.9, 0, -12);
  sun.position.set(7.9 + 0.71 * 40, 19, -12 + 0.71 * 40);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 8, far: 100 });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.3, 500);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.minDistance = 5;
  controls.maxDistance = 190;

  const loader = new GLTFLoader();
  loader.setDRACOLoader(new DRACOLoader().setDecoderPath('node_modules/three/examples/jsm/libs/draco/gltf/'));
  const interiors = new Map(); // url -> Promise of a scene
  let model = null;
  let interior = null;
  let layers = { roof: true, floor2: true, basement: false };
  let topOfHouse = 11;
  let preset = 'overview';
  let tween = 0;
  let queued = false;

  const draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      renderer.render(scene, camera);
      place();
    });
  };
  controls.addEventListener('change', draw);
  // rendering is on demand, so draw again whenever a texture arrives
  THREE.DefaultLoadingManager.onProgress = draw;
  controls.addEventListener('start', () => {
    cancelAnimationFrame(tween);
    preset = '';
  });

  /* keeps the HTML buttons (door arrow, room names) on their 3D points */
  function place() {
    const put = (node, point, visible) => {
      const p = point.clone().project(camera);
      const seen = visible && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 && p.z < 1;
      node.hidden = !seen;
      if (seen) node.style.transform = `translate(${((p.x + 1) / 2) * host.clientWidth}px, ${((1 - p.y) / 2) * host.clientHeight}px) translate(-50%, -100%)`;
    };
    const closed = layers.roof && layers.floor2 && !layers.basement;
    put(door, DOOR, Boolean(model) && closed && camera.position.z > DOOR.z);
    const names = [...labels.children].map((node) => ({ node, at: new THREE.Vector3(...node.dataset.at.split(',').map(Number)) }));
    names.sort((a, b) => a.at.distanceToSquared(camera.position) - b.at.distanceToSquared(camera.position));
    // a name that would cover a nearer one shrinks to a dot; hover or focus opens it
    const taken = [];
    for (const { node, at } of names) {
      node.classList.remove('is-dot');
      put(node, at, true);
      if (node.hidden) continue;
      const r = node.getBoundingClientRect();
      if (taken.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top)) node.classList.add('is-dot');
      else taken.push(r);
    }
  }

  /* camera position that keeps every corner of the box inside the frame */
  function frame(target, direction, bounds) {
    const forward = direction.clone().normalize().negate();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward);
    const tanY = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const tanX = tanY * camera.aspect;
    let distance = 0;
    for (let i = 0; i < 8; i++) {
      const corner = new THREE.Vector3(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).sub(target);
      const depth = corner.dot(forward);
      distance = Math.max(distance, Math.abs(corner.dot(right)) / tanX - depth, Math.abs(corner.dot(up)) / tanY - depth);
    }
    return distance * 1.04;
  }

  function presetOf(name) {
    const h = topOfHouse;
    const views = {
      overview: [[-0.55, 0.62, 1], box(0, 0, -24.9, 15.8, h, 0)],
      front: [[0, 0.07, 1], box(-0.2, 0, -11.3, 16, h, -10.2)],
      street: [[-0.32, 0.03, 1], box(-0.3, 0, -10.5, 16.1, h, 0)],
      top: [[0, 1, 0.001], box(-0.3, 0, -24.9, 16.1, 1, 0)],
      yard: [[0.45, 0.85, 0.55], box(0, 0, -11.5, 15.8, 4, -0.2)],
      plan: [[0, 1, 0.42], box(-0.2, layers.basement ? -2.9 : 0, -23, 16, layers.basement ? 0 : layers.floor2 ? 7.2 : 3.6, -10)],
    };
    const [direction, bounds] = views[name];
    return { target: bounds.getCenter(new THREE.Vector3()), direction: new THREE.Vector3(...direction), bounds };
  }

  function measure() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return false;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
  }

  /* dollhouse rooms get a soft light from above with faint shadows */
  function light() {
    const open = !(layers.roof && layers.floor2) || layers.basement;
    sun.position.set(7.9 + (open ? 9 : 0.71 * 40), open ? 40 : 19, -12 + (open ? 7 : 0.71 * 40));
    sun.color.set(open ? '#fff0dc' : '#ffd3a0');
    sun.intensity = open ? 1.1 : 2.6;
    sun.shadow.intensity = open ? 0.35 : 1;
    fill.intensity = open ? 1.7 : 1.25;
    back.intensity = open ? 0.3 : 0.55;
  }

  /* front view: like the hero render, without the street wall and yard buildings */
  function applyVisibility() {
    const { roof, floor2, basement } = layers;
    base.visible = !basement;
    light();
    const visible = {
      roof: !basement && roof && floor2, floor2: !basement && floor2, floor1: !basement,
      site: !basement, context: !basement, front: !basement && preset !== 'front',
    };
    model?.traverse((node) => {
      if (node.userData.layer in visible) node.visible = visible[node.userData.layer];
    });
    if (interior) interior.scene.visible = true;
  }

  function setView(name, instant = false) {
    measure(); // the stage may have just been unhidden
    preset = name;
    applyVisibility();
    const view = presetOf(name);
    const end = new THREE.Spherical().setFromVector3(view.direction.normalize().multiplyScalar(frame(view.target, view.direction, view.bounds)));
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const start = controls.target.clone();
    let turn = end.theta - from.theta;
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    cancelAnimationFrame(tween);
    const apply = (t) => {
      const k = t * t * (3 - 2 * t);
      controls.target.lerpVectors(start, view.target, k);
      camera.position.setFromSpherical(new THREE.Spherical(
        THREE.MathUtils.lerp(from.radius, end.radius, k), THREE.MathUtils.lerp(from.phi, end.phi, k), from.theta + turn * k,
      )).add(controls.target);
      controls.update();
      draw();
    };
    if (instant || still.matches) {
      apply(1);
      return;
    }
    const began = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - began) / 650);
      apply(t);
      if (t < 1) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
  }

  new ResizeObserver(() => {
    if (!measure()) return;
    if (preset) setView(preset, true);
    draw();
  }).observe(host);

  canvas.addEventListener('keydown', (event) => {
    const offset = camera.position.clone().sub(controls.target);
    const s = new THREE.Spherical().setFromVector3(offset);
    const turn = 0.1;
    if (event.key === 'ArrowLeft') s.theta -= turn;
    else if (event.key === 'ArrowRight') s.theta += turn;
    else if (event.key === 'ArrowUp') s.phi -= turn;
    else if (event.key === 'ArrowDown') s.phi += turn;
    else if (event.key === '+' || event.key === '=') s.radius *= 0.9;
    else if (event.key === '-') s.radius /= 0.9;
    else return;
    event.preventDefault();
    preset = '';
    s.phi = THREE.MathUtils.clamp(s.phi, 0.01, controls.maxPolarAngle);
    s.radius = THREE.MathUtils.clamp(s.radius, controls.minDistance, controls.maxDistance);
    camera.position.setFromSpherical(s).add(controls.target);
    controls.update();
    draw();
  });

  /* neighbours become plain translucent massing, the exported street and ground give way to the base */
  const massing = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false });
  massing.userData.shared = true;
  function quieten(root) {
    const drop = [];
    for (const layer of root.children) {
      if (layer.userData.layer !== 'context') continue;
      layer.traverse((node) => {
        if (!node.isMesh) return;
        if (!/nb_/.test(node.material.name)) {
          drop.push(node);
          return;
        }
        node.material = massing;
        node.castShadow = false;
        node.receiveShadow = false;
      });
    }
    for (const node of drop) {
      node.removeFromParent();
      node.geometry.dispose();
    }
  }

  async function fetchScene(url) {
    const { scene: loaded } = await loader.loadAsync(url);
    const dressed = new Map();
    loaded.traverse((node) => {
      if (!node.isMesh) return;
      if (!dressed.has(node.material)) dressed.set(node.material, dress(node.material, anisotropy));
      node.material = dressed.get(node.material);
      node.castShadow = !node.material.transparent;
      node.receiveShadow = true;
    });
    loaded.updateMatrixWorld(true);
    return loaded;
  }

  function release(root) {
    if (!root) return;
    scene.remove(root);
    root.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
      if (node.geometry && !node.geometry.userData.shared) node.geometry.dispose();
      if (node.material && !node.material.userData.shared) node.material.dispose();
    });
  }

  let request = 0; // a slow model must not replace the one asked for after it
  function clear() {
    request += 1;
    release(model);
    model = null;
    draw();
  }

  return {
    async load(url, label) {
      const id = ++request;
      const next = await fetchScene(url);
      if (id !== request) {
        release(next);
        return;
      }
      clear();
      model = next;
      let high = 8;
      quieten(model);
      for (const layer of [...model.children]) {
        if (layer.userData.layer === 'roof') high = Math.max(high, new THREE.Box3().setFromObject(layer).max.y);
        if (['site', 'front'].includes(layer.userData.layer)) plantLayer(layer);
      }
      topOfHouse = high;
      const context = model.children.find((c) => c.userData.layer === 'context') ?? model;
      context.add(trees([[1.15, 6.35, 2.8], [-2, -1.6, 2.6], [17.8, -1.6, 2.4]]));
      canvas.setAttribute('aria-label', label);
      scene.add(model);
      setView(layers.roof && layers.floor2 && !layers.basement ? 'overview' : 'plan', true);
    },
    clear,
    setView,
    /* url of the furniture layer to show, or null; loaded on first use */
    async setInterior(url, finishes = {}) {
      const paint = (root) => root.traverse((node) => node.isMesh && tint(node.material, finishes));
      if (interior?.url === url) {
        if (interior.scene) paint(interior.scene);
        draw();
        return;
      }
      if (interior) scene.remove(interior.scene);
      interior = null;
      draw();
      if (!url) return;
      if (!interiors.has(url)) interiors.set(url, fetchScene(url));
      const wanted = { url, scene: null };
      interior = wanted;
      try {
        wanted.scene = await interiors.get(url);
      } catch (error) {
        interiors.delete(url);
        throw error;
      }
      if (interior !== wanted) return;
      paint(wanted.scene);
      scene.add(wanted.scene);
      draw();
    },
    setLayers(next) {
      const was = `${layers.roof}${layers.floor2}${layers.basement}`;
      layers = { ...layers, ...next };
      applyVisibility();
      if (was !== `${layers.roof}${layers.floor2}${layers.basement}`) {
        setView(layers.roof && layers.floor2 && !layers.basement ? 'overview' : 'plan');
      }
      draw();
    },
    redraw: draw,
    zoom(factor) {
      preset = '';
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance));
      camera.position.copy(controls.target).add(offset);
      controls.update();
      draw();
    },
  };
}
