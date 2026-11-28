import * as T from '../vendor/three.module.min.js';
import { createPadVapor } from './pad-vapor.js';
import { buildVehicle, buildPlatform } from './vehicle.js';
import {
  clamp,
  ease,
  makeRenderer,
  drawScene,
  size,
  makeStars,
  orbitInput,
  frameCamera,
  surfaceLighting,
} from './scene.js';
const v = (x, y, z) => new T.Vector3(x, y, z);
function createSky(scene, redraw) {
  const loader = new T.TextureLoader();
  const range = loader.load(new URL('../assets/mission-range.webp', import.meta.url).href, redraw);
  const sea = loader.load(new URL('../assets/ocean.webp', import.meta.url).href, redraw);
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { space: { value: 0 }, atSea: { value: 0 }, range: { value: range }, sea: { value: sea } },
    vertexShader:
      'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 dir;uniform float space;uniform float atSea;uniform sampler2D range;uniform sampler2D sea;
    void main(){vec3 n=normalize(dir);float az=atan(n.x,-n.z)/6.2831853+.5;
    float u=1.-abs(fract(az*1.75)*2.-1.);float lat=asin(clamp(n.y,-1.,1.));
    vec3 ground=texture2D(range,vec2(u,clamp(.48+lat*.94,0.002,.998))).rgb;
    vec3 ocean=texture2D(sea,vec2(az,clamp(.5+lat/3.14159,0.002,.998))).rgb;
    vec3 cosmos=mix(vec3(.055,.11,.19),vec3(.007,.016,.035),smoothstep(-.35,.22,n.y));
    gl_FragColor=vec4(mix(mix(ground,ocean,atSea),cosmos,space),1.);}`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(800, 56, 36), mat);
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}
function label(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#dfebe6';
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
    grid = new T.GridHelper(54, 54, 0x70808b, 0x35434d);
  grid.position.y = 0.012;
  grid.material.transparent = true;
  grid.material.opacity = 0.53;
  group.add(grid);
  const floor = new T.Mesh(
    new T.PlaneGeometry(75, 75),
    new T.MeshStandardMaterial({ color: 0x222b30, roughness: 0.84, metalness: 0.08 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.01;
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
      new T.LineBasicMaterial({ color: 0x8eafa8 }),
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
  const renderer = makeRenderer(canvas),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.09, 1200);
  const studioColor = new T.Color(0x192128);
  scene.environment = surfaceLighting();
  const sky = createSky(scene, redraw),
    stars = makeStars(scene, 690, 1400),
    vehicle = buildVehicle();
  scene.add(vehicle.root);
  const launch = buildPlatform(false),
    barge = buildPlatform(true);
  barge.position.x = 96;
  scene.add(launch, barge);
  for (const object of [vehicle.root, launch, barge])
    object.traverse((child) => {
      if (child.isMesh && !child.material.transparent) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  const vapor = createPadVapor();
  scene.add(vapor.mesh);
  const hangar = scaleBay();
  scene.add(hangar);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(7, 5),
    new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const textures = new T.TextureLoader();
  const earthTex = textures.load(new URL('../assets/earth/surface.webp', import.meta.url).href, redraw);
  earthTex.colorSpace = T.SRGBColorSpace;
  const cloudTex = textures.load(new URL('../assets/earth/clouds.webp', import.meta.url).href, redraw);
  const horizon = new T.Group();
  horizon.add(
    new T.Mesh(
      new T.SphereGeometry(220, 80, 48),
      new T.MeshLambertMaterial({ map: earthTex, color: 0xc2dafa }),
    ),
  );
  horizon.add(
    new T.Mesh(
      new T.SphereGeometry(220.5, 80, 48),
      new T.MeshLambertMaterial({
        color: 0xe2efff,
        alphaMap: cloudTex,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  scene.add(horizon);
  horizon.rotation.set(0.65, 0.44, 0.13);
  scene.add(new T.HemisphereLight(0xe9f4ff, 0xaaa59c, 1.65));
  const sun = new T.DirectionalLight(0xffecd6, 2.6);
  sun.position.set(-15, 24, 20);
  scene.add(sun, sun.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 19, bottom: -15, near: 0.5, far: 94 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00018;
  let shadowState = '';
  const rim = new T.DirectionalLight(0x9ecdf9, 1.3);
  rim.position.set(9, 7, -11);
  scene.add(rim);
  const orbit = orbitInput(canvas, redraw, { yaw: 0.45, pitch: 0.1, zoom: 1 });
  function render(t, mode, exploded, detail = 'stack') {
    const aspect = size(renderer, camera);
    const inspect = mode === 'hangar',
      launchMotion = ease(t, 3, 16.8),
      separation = ease(t, 16.4, 25),
      returning = ease(t, 24, 43),
      landing = ease(t, 39, 47);
    const { booster, upper } = vehicle;
    let follow = mode === 'auto' ? (t < 26 ? 'upper' : t < 49 ? 'booster' : 'upper') : mode;
    const padShot = t < 5,
      landShot = follow === 'booster' && t >= 35,
      atSea = landShot && !inspect;
    const alt = inspect ? 0 : clamp(launchMotion * 1.25) * (atSea ? 1 - ease(t, 35, 44) : 1);
    const splitActive = t >= 17;
    let target = v(0, 10.5, 0),
      span = 26;
    if (inspect) {
      booster.position.set(0, 0, 0);
      upper.position.set(0, 13.6 + (exploded ? 3.2 : 0), 0);
      booster.rotation.set(0, 0, 0);
      upper.rotation.set(0, 0, 0);
      vehicle.articulate({ leg: exploded ? 1 : 0, fin: exploded ? 1 : 0, cover: exploded ? 0.34 : 0 });
      target.y = exploded ? 12.1 : 10.5;
      span = exploded ? 30 : 25;
      if (detail === 'payload') {
        target.y = upper.position.y + 5.2;
        span = exploded ? 8.8 : 6.3;
      }
      if (detail === 'joint') {
        target.y = 13.15 + (exploded ? 1.4 : 0);
        span = exploded ? 8.0 : 5.0;
      }
      if (detail === 'gear') {
        target.y = exploded ? 2.25 : 3.9;
        span = exploded ? 8.9 : 10.0;
      }
    } else {
      const lift = v(launchMotion * 13, launchMotion * 48, 0),
        tilt = -0.62 * launchMotion;
      booster.position.copy(lift);
      booster.rotation.set(0, 0, tilt);
      const upperBase = v(-Math.sin(tilt) * 13.6, Math.cos(tilt) * 13.6, 0).add(lift);
      upper.position.copy(upperBase);
      upper.rotation.set(0, 0, tilt);
      if (t > 16.4) {
        const far = ease(t, 22, 57);
        upper.position.add(v(separation * 8 + far * 84, separation * 9 + far * 42, 0));
        upper.rotation.z = tilt - separation * 0.26 - far * 0.58;
        booster.position.x += separation * 3 + returning * 80;
        booster.position.y += separation * 3 - returning * 28 - landing * 23;
        booster.rotation.z = tilt * (1 - separation) + Math.sin(Math.PI * ease(t, 17, 28)) * 1.85;
      }
      vehicle.articulate({
        leg: ease(t, 40, 45.8),
        fin: ease(t, 19, 23),
        cover: ease(t, 24, 29),
        boosterFire:
          t < 16.35 ? ease(t, 2.5, 3.5) : t < 47 ? 0.32 * ease(t, 39, 42) * (1 - ease(t, 46.6, 47)) : 0,
        upperFire: ease(t, 18, 19.5) * (1 - ease(t, 49, 54)) * 0.8,
        time: t,
      });
      if (!splitActive) {
        target.copy(booster.position).add(v(-Math.sin(tilt) * 10.5, Math.cos(tilt) * 10.5, 0));
        span = padShot ? 28 : 30;
      } else if (t < 23 && mode === 'auto') {
        const a = v(0, 6.7, 0).applyQuaternion(booster.quaternion).add(booster.position),
          b = v(0, 3.2, 0).applyQuaternion(upper.quaternion).add(upper.position);
        target.copy(a).lerp(b, 0.5);
        span = Math.max(27, a.distanceTo(b) + 17);
      } else {
        const body = follow === 'booster' ? booster : upper,
          mid = follow === 'booster' ? 6.7 : 2.85;
        target.copy(v(0, mid, 0).applyQuaternion(body.quaternion)).add(body.position);
        span = follow === 'booster' ? (landShot ? 22 : 19) : 14;
      }
    }
    booster.visible = inspect || !splitActive || follow === 'booster' || t < 25;
    upper.visible = inspect || !splitActive || follow === 'upper' || t < 25;
    launch.visible = !inspect && !atSea && t < 12;
    barge.visible = atSea;
    hangar.visible = inspect;
    sky.visible = !inspect;
    stars.visible = !inspect && alt > 0.65;
    stars.material.opacity = alt * 0.85;
    const spaceEarth = !inspect && alt > 0.8;
    horizon.visible = spaceEarth;
    horizon.position.set(target.x + 8, target.y - 258, target.z - 135);
    shadow.visible = inspect || t < 7 || atSea;
    shadow.position.set(inspect ? 0 : booster.position.x, 0.02, booster.position.z);
    shadow.material.opacity = inspect ? 0.8 : 1 - clamp(booster.position.y / 14);
    vapor.update(t, atSea);
    vapor.mesh.visible &&= !inspect;
    const groundLighting = inspect || t < 9 || atSea;
    sun.castShadow = groundLighting;
    const key = groundLighting
      ? inspect
        ? 'studio' + exploded
        : (atSea ? 'deck' : 'pad') + Math.min(t, 47)
      : '';
    if (key !== shadowState) {
      shadowState = key;
      renderer.shadowMap.needsUpdate = groundLighting;
    }
    const litX = atSea ? 96 : 0;
    sun.position.set(litX - 15, 31, 20);
    sun.target.position.set(litX, 5, 0);
    scene.background = inspect ? studioColor : null;
    const distance =
      (span / (2 * Math.tan((camera.fov * Math.PI) / 360)) / orbit.state.zoom) *
      Math.max(1, 0.72 / aspect);
    const pitch = orbit.state.pitch + (spaceEarth ? 0.15 : 0);
    // Keep an orbiting ground camera above the deck even at maximum zoom.
    const minPitch = groundLighting
      ? Math.asin(clamp((0.28 - target.y) / distance, -1, 1))
      : -Math.PI / 2;
    frameCamera(camera, target, distance, orbit.state.yaw, Math.max(pitch, minPitch));
    sky.position.copy(camera.position);
    sky.material.uniforms.space.value = alt;
    sky.material.uniforms.atSea.value = atSea ? 1 : 0;
    drawScene(renderer, scene, camera);
  }
  return { render, orbit };
}
