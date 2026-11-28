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
  renderer.outputColorSpace = T.SRGBColorSpace;
  return renderer;
}
// A device can lose its context between animation frames, before the DOM event fires.
export function drawScene(renderer, scene, camera) {
  const gl = renderer.getContext();
  if (gl.isContextLost()) return;
  try {
    renderer.render(scene, camera);
  } catch (error) {
    if (!gl.isContextLost()) throw error;
  }
}

const renderSize = new T.Vector2();
export function size(renderer, camera) {
  const canvas = renderer.domElement;
  const width = Math.max(1, canvas.clientWidth),
    height = Math.max(1, canvas.clientHeight);
  // Bound the backing store on large high-density screens and when a panel expands.
  const ratio = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(4_000_000 / (width * height)));
  renderer.getSize(renderSize);
  if (renderSize.x !== width || renderSize.y !== height || renderer.getPixelRatio() !== ratio)
    renderer.setDrawingBufferSize(width, height, ratio);
  const aspect = width / height;
  if (camera.aspect !== aspect) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  return aspect;
}

// Broad daylight and narrow studio reflections give bare metal a legible curved surface.
let environmentMap;
export function surfaceLighting() {
  if (environmentMap) return environmentMap;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d'),
    sky = ctx.createLinearGradient(0, 0, 0, 128);
  for (const [position, color] of [
    [0, '#879fb6'],
    [0.42, '#b9cbd8'],
    [0.49, '#e5dbce'],
    [0.54, '#646362'],
    [1, '#303639'],
  ])
    sky.addColorStop(position, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 128);
  for (const [x, y, w, h, color] of [
    [44, 18, 18, 38, '#fbf6e8'],
    [169, 24, 7, 47, '#c8dae8'],
    [116, 60, 26, 12, '#3d454a'],
  ]) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  environmentMap = new T.CanvasTexture(c);
  environmentMap.colorSpace = T.SRGBColorSpace;
  environmentMap.mapping = T.EquirectangularReflectionMapping;
  return environmentMap;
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
  function restore(values) {
    if (!values || values.length !== 3 || !values.every(Number.isFinite)) return;
    const [yaw, pitch, level] = values;
    state.yaw = yaw % (2 * Math.PI);
    state.pitch = clamp(pitch, -1.46, 1.46);
    state.zoom = clamp(level, 0.65, 2.5);
    redraw();
  }
  return { state, zoom, reset, restore };
}
export function frameCamera(camera, target, radius, yaw, pitch) {
  camera.position.set(
    target.x + radius * Math.sin(yaw) * Math.cos(pitch),
    target.y + radius * Math.sin(pitch),
    target.z + radius * Math.cos(yaw) * Math.cos(pitch),
  );
  camera.lookAt(target);
}
