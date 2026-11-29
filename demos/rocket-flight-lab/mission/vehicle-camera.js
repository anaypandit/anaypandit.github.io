import * as T from '../vendor/three.module.min.js';
import { buildVehicle } from './vehicle.js';
import { clamp, makeRenderer, drawScene, size, orbitInput, frameCamera, surfaceLighting } from './scene.js';
const v = (x, y, z) => new T.Vector3(x, y, z);
function label(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1c292f';
  g.font = 'bold 34px monospace';
  g.textBaseline = 'middle';
  g.fillText(text, 3, 33);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(3.35, 0.84, 1);
  return sprite;
}
function scaleBay() {
  const group = new T.Group(),
    grid = new T.GridHelper(54, 54, 0x56646a, 0x839197);
  grid.position.y = -0.025;
  grid.material.transparent = true;
  grid.material.opacity = 0.53;
  group.add(grid);
  const floor = new T.Mesh(
    new T.PlaneGeometry(75, 75),
    new T.MeshStandardMaterial({ color: 0x525d60, roughness: 0.84, metalness: 0.08 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.03;
  floor.receiveShadow = true;
  group.add(floor);
  const pts = [];
  for (let i = 0; i <= 21; i++) {
    pts.push(v(-2.6, i, 0), v(-2.6 - (i % 5 === 0 || i === 21 ? 0.49 : 0.2), i, 0));
    if (i % 5 === 0 || i === 21) {
      if (i === 20) continue;
      const s = label(i + ' m');
      s.position.set(-5.15, i, 0);
      group.add(s);
    }
  }
  pts.push(v(-2.6, 0, 0), v(-2.6, 21, 0));
  group.add(
    new T.LineSegments(
      new T.BufferGeometry().setFromPoints(pts),
      new T.LineBasicMaterial({ color: 0x374b50 }),
    ),
  );
  return group;
}
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 63);
  grad.addColorStop(0, 'rgba(10,13,15,.65)');
  grad.addColorStop(0.46, 'rgba(10,13,15,.32)');
  grad.addColorStop(1, 'transparent');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
export function createVehicleCamera(canvas, redraw) {
  const renderer = makeRenderer(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, 0.09, 1200);
  scene.background = new T.Color(0x808c90);
  scene.environment = surfaceLighting();

  const vehicle = buildVehicle();
  vehicle.root.traverse((child) => {
    if (child.isMesh && !child.material.transparent) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  const bay = scaleBay();
  const shadow = new T.Mesh(
    new T.PlaneGeometry(7, 5),
    new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: 0.8, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(vehicle.root, bay, shadow);

  const sun = new T.DirectionalLight(0xffecd6, 2.6);
  sun.position.set(-15, 31, 20);
  sun.target.position.set(0, 5, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 19, bottom: -15, near: 0.5, far: 94 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00018;
  const rim = new T.DirectionalLight(0x9ecdf9, 1.3);
  rim.position.set(9, 7, -11);
  scene.add(sun, sun.target, rim, new T.HemisphereLight(0xe9f4ff, 0xaaa59c, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const orbit = orbitInput(canvas, redraw, { yaw: 0.45, pitch: 0.1, zoom: 1 });
  const target = v(0, 0, 0);
  let previousExploded, previousLegs;
  let disposed = false;
  function restoreShadow() {
    renderer.shadowMap.needsUpdate = true;
    redraw();
  }
  canvas.addEventListener('webglcontextrestored', restoreShadow);
  function render(_time, _mode, exploded, detail = 'stack') {
    if (disposed) return;
    const aspect = size(renderer, camera);
    const feetDeployed = exploded || detail === 'stack' || detail === 'aft';
    if (exploded !== previousExploded || feetDeployed !== previousLegs) {
      vehicle.upper.position.y = 13.6 + (exploded ? 3.2 : 0);
      vehicle.articulate({
        leg: feetDeployed ? 1 : 0,
        fin: exploded ? 1 : 0,
        cover: exploded ? 0.34 : 0,
      });
      renderer.shadowMap.needsUpdate = true;
      previousExploded = exploded;
      previousLegs = feetDeployed;
    }

    let span = exploded ? 30 : 25;
    target.y = exploded ? 12.1 : 10.5;
    if (detail === 'payload') {
      target.y = vehicle.upper.position.y + 5.2;
      span = exploded ? 8.8 : 6.3;
    } else if (detail === 'aft') {
      target.y = 0.85;
      span = 4.8;
    } else if (detail === 'joint') {
      target.y = 13.15 + (exploded ? 1.4 : 0);
      span = exploded ? 8.0 : 5.0;
    } else if (detail === 'gear') {
      target.y = exploded ? 2.25 : 3.9;
      span = exploded ? 8.9 : 10.0;
    }
    const distance =
      (span / (2 * Math.tan((camera.fov * Math.PI) / 360)) / orbit.state.zoom) *
      Math.max(1, 0.72 / aspect);
    const minPitch = Math.asin(clamp((0.28 - target.y) / distance, -1, 1));
    frameCamera(camera, target, distance, orbit.state.yaw, Math.max(orbit.state.pitch, minPitch));
    drawScene(renderer, scene, camera);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextrestored', restoreShadow);
    sun.shadow.dispose();
    // The globe uses the same body materials. Release this renderer's context and its own studio resources.
    for (const group of [bay, shadow]) {
      group.traverse((part) => {
        if (!part.isSprite) part.geometry?.dispose();
        part.material?.map?.dispose();
        part.material?.dispose();
      });
    }
    scene.clear();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { render, orbit, dispose };
}
