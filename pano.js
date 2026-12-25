// 360 tour viewer. Orientation (docs/TOUR_CONTRACT.md): image centre looks to world +Y,
// u = 0.75 to +X. World (x, y, z) is (x, z, -y) here.
import * as THREE from 'three';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const toThree = ([x, y, z]) => new THREE.Vector3(x, z, -y);

export function createPano(host, { onView }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor('#1c1a18');
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
  camera.rotation.order = 'YXZ';
  const geometry = new THREE.SphereGeometry(10, 96, 64);
  geometry.scale(-1, 1, 1); // seen from inside, not mirrored
  const loader = new THREE.TextureLoader();

  let yaw = 0;
  let pitch = 0;
  let current = null; // sphere on screen
  let request = 0;
  let queued = false;
  let pins = []; // {node, direction}

  function render() {
    queued = false;
    camera.rotation.set(pitch, yaw, 0);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    placePins();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    onView(Math.atan2(-forward.z, forward.x)); // heading in plan coordinates
  }
  const draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(render);
  };

  /* Arrows mark only what is in view; the other destinations stay in the row below (`away`). */
  function placePins() {
    const { clientWidth: w, clientHeight: h } = host;
    const inverse = camera.quaternion.clone().invert();
    const placed = [];
    for (const { node, away, direction } of pins) {
      const local = direction.clone().applyQuaternion(inverse);
      const front = local.z < -0.05;
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const x = front ? (local.x / -local.z / (tan * camera.aspect)) : 9;
      const y = front ? (local.y / -local.z / tan) : 9;
      const seen = Math.abs(x) <= 0.95 && Math.abs(y) <= 1.2;
      node.hidden = !seen;
      away.hidden = seen;
      if (!seen) continue;
      const halfW = node.offsetWidth / 2 + 8;
      const halfH = node.offsetHeight / 2 + 8;
      const px = THREE.MathUtils.clamp(((x + 1) / 2) * w, halfW, w - halfW);
      let py = THREE.MathUtils.clamp(((1 - y) / 2) * h, halfH, h - halfH);
      for (const other of placed) {
        if (Math.abs(other.x - px) < halfW * 1.8 && Math.abs(other.y - py) < halfH * 1.8) py = other.y - halfH * 2;
      }
      py = Math.max(py, halfH);
      placed.push({ x: px, y: py });
      node.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
    }
    const row = pins[0]?.away.parentElement;
    if (row) row.hidden = pins.every(({ away }) => away.hidden);
  }

  function turn(dYaw, dPitch) {
    yaw += dYaw;
    pitch = THREE.MathUtils.clamp(pitch + dPitch, -1.35, 1.35);
    draw();
  }
  function zoom(factor) {
    camera.fov = THREE.MathUtils.clamp(camera.fov * factor, 35, 90);
    camera.updateProjectionMatrix();
    draw();
  }

  const pointers = new Map();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? spread() : 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      zoom(before / spread());
      return;
    }
    const perPixel = THREE.MathUtils.degToRad(camera.fov) / canvas.clientHeight;
    turn((e.clientX - last.x) * perPixel, (e.clientY - last.y) * perPixel);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.001));
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const keys = { ArrowLeft: () => turn(0.12, 0), ArrowRight: () => turn(-0.12, 0), ArrowUp: () => turn(0, 0.1),
      ArrowDown: () => turn(0, -0.1), '+': () => zoom(0.9), '=': () => zoom(0.9), '-': () => zoom(1.1) };
    if (!keys[e.key]) return;
    e.preventDefault();
    keys[e.key]();
  });

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }).observe(host);

  canvas.addEventListener('webglcontextrestored', draw);

  function dispose(mesh) {
    scene.remove(mesh);
    mesh.material.map?.dispose();
    mesh.material.dispose();
  }

  function fadeTo(texture) {
    const material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, opacity: still.matches ? 1 : 0 });
    if (texture) material.map = texture;
    else material.color.set('#1c1a18');
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.y = -Math.PI / 2;
    mesh.renderOrder = (current?.renderOrder ?? 0) + 1;
    const old = current;
    current = mesh;
    scene.add(mesh);
    if (old && still.matches) dispose(old);
    if (still.matches) {
      draw();
      return;
    }
    const start = performance.now();
    const step = (now) => {
      material.opacity = Math.min(1, (now - start) / 320);
      render();
      if (material.opacity < 1) requestAnimationFrame(step);
      else if (old) dispose(old);
    };
    requestAnimationFrame(step);
  }

  return {
    canvas,
    zoom,
    /* point: {pos, look}; url may be null while the panorama is still rendering.
       Resolves true when a picture is on screen. */
    async show({ url, pos, look, label, links }) {
      const id = ++request;
      canvas.setAttribute('aria-label', label);
      pins = [];
      let texture = null;
      if (url) {
        try {
          texture = await loader.loadAsync(url);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
        } catch (error) {
          console.warn('panorama not loaded', url, error);
        }
      }
      if (id !== request) {
        texture?.dispose();
        return null;
      }
      const d = toThree(look).sub(toThree(pos)).normalize();
      yaw = Math.atan2(-d.x, -d.z);
      pitch = THREE.MathUtils.clamp(Math.asin(d.y), -0.5, 0.5);
      pins = links.map(({ node, away, at }) => ({ node, away, direction: toThree(at).sub(toThree(pos)).normalize() }));
      fadeTo(texture);
      draw();
      return Boolean(texture);
    },
  };
}
