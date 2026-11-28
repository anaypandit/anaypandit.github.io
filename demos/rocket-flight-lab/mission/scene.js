import * as T from '../vendor/three.module.min.js';
export const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export function ease(t, start, end) {
  const f = clamp((t - start) / (end - start));
  return f * f * (3 - 2 * f);
}
export function makeRenderer(canvas, options = {}) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
    ...options,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace;
  return renderer;
}
export function size(renderer, camera) {
  const c = renderer.domElement,
    w = Math.max(1, c.clientWidth),
    h = Math.max(1, c.clientHeight);
  const v = renderer.getSize(new T.Vector2());
  if (v.x !== w || v.y !== h) renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  return w / h;
}
export function makeStars(scene, radius, count) {
  const pos = [],
    colors = [];
  let seed = 147;
  function next() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < count; i++) {
    const y = next() * 2 - 1,
      a = next() * Math.PI * 2,
      r = Math.sqrt(1 - y * y),
      lum = 0.25 + next() * 0.65;
    pos.push(r * Math.sin(a) * radius, y * radius, r * Math.cos(a) * radius);
    colors.push(lum * 0.88, lum * 0.91, lum);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const points = new T.Points(
    g,
    new T.PointsMaterial({
      size: 1.4,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
    }),
  );
  scene.add(points);
  return points;
}
export function orbitInput(canvas, redraw, defaults) {
  const state = { ...defaults };
  const pointers = new Map();
  let span = 0;
  function orbit(dx, dy) {
    state.yaw += dx;
    state.pitch = clamp(state.pitch + dy, -1.46, 1.46);
    redraw();
  }
  function zoom(factor) {
    state.zoom = clamp(state.zoom * factor, 0.65, 2.5);
    redraw();
  }
  function distance() {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function reset() {
    Object.assign(state, defaults);
    redraw();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (pointers.size === 2) span = distance();
  });
  canvas.addEventListener('pointermove', (e) => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const d = distance();
      if (span > 0) zoom(d / span);
      span = d;
    } else if (pointers.size === 1) orbit(-(e.clientX - old.x) * 0.009, (e.clientY - old.y) * 0.009);
  });
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (document.activeElement !== canvas && !e.ctrlKey) return;
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.001));
    },
    { passive: false },
  );
  canvas.addEventListener('keydown', (e) => {
    const actions = {
      ArrowLeft: () => orbit(-0.12, 0),
      ArrowRight: () => orbit(0.12, 0),
      ArrowUp: () => orbit(0, 0.1),
      ArrowDown: () => orbit(0, -0.1),
      '+': () => zoom(1.15),
      '=': () => zoom(1.15),
      '-': () => zoom(1 / 1.15),
      Home: reset,
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  });
  return { state, zoom, reset };
}
export function frameCamera(camera, target, radius, yaw, pitch) {
  camera.position.set(
    target.x + radius * Math.sin(yaw) * Math.cos(pitch),
    target.y + radius * Math.sin(pitch),
    target.z + radius * Math.cos(yaw) * Math.cos(pitch),
  );
  camera.lookAt(target);
}
