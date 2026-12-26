// A career as a stack of glass: one slab per role, thickness = months spent there.
// The same draw() serves the live page (spring + scroll) and the README loop (?capture).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const capture = new URLSearchParams(location.search).has('capture');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const stage = document.querySelector('.stage');
const rows = [...document.querySelectorAll('.career button')];
const MONTHS = [25, 30, 3, 3]; // newest first, same order as the list

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: capture });
renderer.setPixelRatio(capture ? devicePixelRatio : Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
stage.append(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(3, 6, 4);
scene.add(key);

const stack = new THREE.Group();
scene.add(stack);
const GAP = 0.3;
const heights = MONTHS.map(m => 0.2 + m * 0.032);
const total = heights.reduce((a, b) => a + b, 0) + GAP * (heights.length - 1);
let top = total / 2;
const slabs = heights.map(h => {
  const material = new THREE.MeshPhysicalMaterial({
    roughness: 0.12, metalness: 0, transmission: 0.92, thickness: 1.2, ior: 1.45,
    clearcoat: 1, clearcoatRoughness: 0.08, attenuationDistance: 3,
  });
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(3, h, 3, 5, Math.min(0.14, h / 2.2)), material);
  mesh.position.y = top - h / 2;
  top -= h + GAP;
  stack.add(mesh);
  return mesh;
});

const clear = new THREE.Color(), ice = new THREE.Color();
function theme() {
  const d = dark.matches;
  scene.background = new THREE.Color(d ? 0x050608 : 0xf5f5f7);
  clear.set(d ? 0xc9d1dc : 0xffffff);
  ice.set(d ? 0x3fa9f5 : 0x2b94d9);
  scene.environmentIntensity = d ? 0.75 : 1;
}

function resize() {
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Keep the whole stack, including a pulled-out slab, inside any stage shape.
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = Math.max((total + 2.6) / 2 / half, 6 / 2 / (half * camera.aspect));
  camera.position.set(0, distance * 0.36, distance * 0.93);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}

/** weights[i] in 0..1: how far slab i is pulled out. */
function draw(weights, yaw) {
  stack.rotation.y = yaw;
  slabs.forEach((slab, i) => {
    const w = weights[i];
    // Pull toward the viewer's right whatever the stack's yaw is.
    slab.position.x = Math.cos(yaw) * w * 0.75;
    slab.position.z = Math.sin(yaw) * w * 0.75;
    slab.material.color.lerpColors(clear, ice, THREE.MathUtils.clamp(w, 0, 1));
    slab.material.transmission = 0.92 - 0.5 * THREE.MathUtils.clamp(w, 0, 1);
  });
  renderer.render(scene, camera);
}

let active = 0;
function select(i) {
  if (i === active) return;
  rows[active].removeAttribute('aria-current');
  rows[active = i].setAttribute('aria-current', 'true');
}

theme();
resize();

if (capture) {
  document.body.classList.add('capture');
  resize();
  // Deterministic loop: each role holds, then hands over with an ease-out.
  window.seek = t => {
    const at = t * rows.length, i = Math.floor(at), k = Math.min(1, (at - i) / 0.3);
    const e = 1 - (1 - k) ** 3, prev = (i + rows.length - 1) % rows.length;
    select(i);
    draw(rows.map((_, n) => n === i ? e : n === prev ? 1 - e : 0), Math.PI / 4 + Math.sin(t * Math.PI * 2) * 0.22);
  };
} else {
  const range = () => document.documentElement.scrollHeight - innerHeight;
  rows.forEach((row, i) => row.addEventListener('click', () => {
    if (range() <= 0) return select(i);
    scrollTo({ top: range() * (i + 0.5) / rows.length, behavior: 'smooth' });
  }));
  addEventListener('scroll', () => {
    if (range() > 0) select(Math.min(rows.length - 1, Math.floor(scrollY / range() * rows.length)));
  }, { passive: true });

  const weights = rows.map((_, i) => +(i === active)), speed = rows.map(() => 0);
  let yaw = Math.PI / 4, last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    const progress = range() > 0 ? scrollY / range() : 0;
    const target = Math.PI / 4 + (reduced.matches ? 0 : progress * 1.2);
    yaw += (target - yaw) * (1 - Math.exp(-dt * 6));
    weights.forEach((w, i) => {
      if (reduced.matches) { weights[i] = +(i === active); return; }
      speed[i] += ((+(i === active) - w) * 170 - speed[i] * 26) * dt; // critically damped, no bounce
      weights[i] = w + speed[i] * dt;
    });
    draw(weights, yaw);
  });
}
new ResizeObserver(resize).observe(stage);
dark.addEventListener('change', theme);
