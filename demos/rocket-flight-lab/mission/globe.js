import * as T from '../vendor/three.module.min.js';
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
import { earthModel, missionPosition } from './world-state.js';
import { buildVehicle, buildPlatform } from './vehicle.js';
import { siteSurface } from './site-surface.js';
const V = (...args) => new T.Vector3(...args),
  rad = Math.PI / 180,
  { a, f } = earthModel,
  e2 = f * (2 - f);
function frameAt(p) {
  const lat = p.lat * rad,
    lon = p.lon * rad;
  const up = V(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  const east = V(-Math.sin(lon), 0, -Math.cos(lon)),
    south = east.clone().cross(up);
  const basis = new T.Matrix4().makeBasis(east, up, south);
  return new T.Quaternion().setFromRotationMatrix(basis);
}
function ellipsoid(offset = 0) {
  const geo = new T.SphereGeometry(1, 256, 160),
    pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      n = a / Math.sqrt(1 - e2 * y * y);
    pos.setXYZ(i, (n + offset) * pos.getX(i), (n * (1 - e2) + offset) * y, (n + offset) * pos.getZ(i));
  }
  return geo;
}
export async function createGlobe(canvas, redraw, recording = null) {
  const renderer = makeRenderer(canvas, { logarithmicDepthBuffer: true }),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.08, 1.6e8);
  renderer.setClearColor(0x03070e, 1);
  scene.environment = surfaceLighting();
  const stars = makeStars(scene, 7e7, 2100),
    daySky = new T.Color(0x91aec1),
    spaceSky = new T.Color(0x03070e),
    skyColor = new T.Color();
  const loader = new T.TextureLoader(),
    [map, cloud] = await Promise.all(
      ['surface', 'clouds'].map((name) =>
        loader.loadAsync(new URL('../assets/earth/' + name + '.webp', import.meta.url).href),
      ),
    );
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  scene.add(new T.Mesh(ellipsoid(), new T.MeshPhongMaterial({ map, shininess: 4, specular: 0x141e2a })));
  const clouds = new T.Mesh(
    ellipsoid(3800),
    new T.MeshLambertMaterial({
      color: 0xffffff,
      alphaMap: cloud,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  scene.add(clouds);
  const atmosphere = new T.Mesh(
    ellipsoid(65000),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader:
        '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 n;varying vec3 v;void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-mvPosition.xyz;gl_Position=projectionMatrix*mvPosition;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader:
        '#include <logdepthbuf_pars_fragment>\nvarying vec3 n;varying vec3 v;void main(){\n#include <logdepthbuf_fragment>\nfloat rim=pow(max(0.,1.-abs(dot(normalize(n),normalize(v)))),9.);gl_FragColor=vec4(.16,.46,.90,.58*rim);}',
    }),
  );
  scene.add(atmosphere);
  scene.add(new T.AmbientLight(0xc4d5e5, 0.66));
  const sun = new T.DirectionalLight(0xfff2df, 2.15);
  // Exhibition daylight on the Indian subcontinent. Recorded tracks keep the original light.
  if (recording) sun.position.set(2, 1.5, 2.7);
  else sun.position.set(2.6, 1.7, -1.1);
  scene.add(sun);
  const vehicle = buildVehicle();
  scene.add(vehicle.root);
  const sample = recording?.sample || missionPosition,
    total = recording?.duration || 60,
    paths = new T.Group();
  scene.add(paths);
  function trace(key, color) {
    const points = [];
    for (let i = 0; i <= 300; i++) {
      points.push(V(...sample((total * i) / 300)[key].point));
    }
    const g = new T.BufferGeometry().setFromPoints(points),
      mat = new T.LineDashedMaterial({
        color,
        dashSize: 25000,
        gapSize: 14000,
        opacity: 0.68,
        transparent: true,
      });
    const reference = new T.Line(g, mat);
    reference.computeLineDistances();
    paths.add(reference);
    const front = new T.Line(g.clone(), new T.LineBasicMaterial({ color }));
    paths.add(front);
    return (t) => front.geometry.setDrawRange(0, Math.floor(clamp(t / total) * 300) + 1);
  }
  const ascent = trace('upper', 0xff9966),
    recovery = recording ? null : trace('booster', 0x87e6bf);
  const first = sample(0).upper;
  const overviewPose = {
    yaw: Math.PI / 2 + (first.lon - (recording ? 0 : 16)) * rad,
    pitch: (first.lat + (recording ? 0 : 5)) * rad,
    zoom: 1,
  };
  const orbit = orbitInput(canvas, redraw, overviewPose);
  const pad = recording ? null : buildPlatform(false);
  const derivatives = renderer.capabilities.isWebGL2 || renderer.extensions.has('OES_standard_derivatives');
  const ground = pad ? siteSurface(a, derivatives) : null;
  const chaseFog = new T.FogExp2(daySky, 0);
  if (pad) {
    pad.position.set(...first.point);
    pad.quaternion.copy(frameAt(first));
    pad.add(ground);
    scene.add(pad);
  }

  function render(t, showPaths = true, view = 'globe') {
    const aspect = size(renderer, camera),
      global = view === 'globe',
      m = sample(t),
      track = view === 'booster' ? m.booster : m.upper;
    const q = frameAt(track),
      target = V(...track.point),
      mag = global ? Math.max(1, Math.min(120000, 98000 / orbit.state.zoom)) : 1;
    const separated = !m.attached,
      tilt = recording ? 0 : -0.68 * ease(t, 3, 17);
    vehicle.booster.position.set(...m.booster.point);
    vehicle.booster.quaternion.copy(frameAt(m.booster));
    vehicle.booster.rotateZ(
      recording
        ? 0
        : separated
          ? tilt * (1 - ease(t, 17, 25)) + Math.sin(Math.PI * ease(t, 17, 28)) * 1.75
          : tilt,
    );
    vehicle.upper.position.set(...m.upper.point);
    vehicle.upper.quaternion.copy(frameAt(m.upper));
    vehicle.upper.rotateZ(tilt - (recording ? 0 : 0.86 * ease(t, 17, 54)));
    vehicle.booster.scale.setScalar(mag);
    vehicle.upper.scale.setScalar(mag);
    if (m.attached) {
      vehicle.upper.position
        .copy(vehicle.booster.position)
        .add(V(0, 13.6 * mag, 0).applyQuaternion(vehicle.booster.quaternion));
    } else if (t < 18) {
      vehicle.upper.position.add(
        V(0, 13.6 * mag * (1 - ease(t, 17, 18)), 0).applyQuaternion(vehicle.upper.quaternion),
      );
    }
    vehicle.articulate(
      recording
        ? {}
        : {
            leg: ease(t, 40, 45.8),
            fin: ease(t, 19, 23),
            cover: ease(t, 24, 29),
            boosterFire: t >= 3 && t < 16.4 ? 1 : t > 40 && t < 47 ? 0.42 : 0,
            upperFire: t >= 18 && t < 54 ? 0.7 : 0,
            time: t,
          },
    );
    if (global) {
      camera.up.set(0, 1, 0);
      frameCamera(
        camera,
        V(0, 0, 0),
        (Math.max(3.9, 3.9 / aspect) * a) / orbit.state.zoom,
        orbit.state.yaw,
        orbit.state.pitch,
      );
    } else {
      const body = m.attached ? vehicle.booster : view === 'booster' ? vehicle.booster : vehicle.upper;
      target
        .copy(body.position)
        .add(
          V(0, m.attached ? 10.5 : view === 'booster' ? 6.8 : 2.65, 0).applyQuaternion(body.quaternion),
        );
      const zoom = orbit.state.zoom,
        span = m.attached ? 32 : view === 'booster' ? 22 : 16;
      const d = ((span / (2 * Math.tan((camera.fov * rad) / 2))) * Math.max(1, 0.8 / aspect)) / zoom;
      // Orient a fresh exhibit chase above the horizon in its local frame. Preserve
      // pointer/keyboard orbit and shared camera pose relative to that starting view.
      const yaw = recording ? orbit.state.yaw : orbit.state.yaw - overviewPose.yaw + 0.45,
        pitch = clamp(
          recording ? orbit.state.pitch : orbit.state.pitch - overviewPose.pitch + 0.14,
          0.035,
          1.45,
        );
      const offset = V(
        d * Math.sin(yaw) * Math.cos(pitch),
        d * Math.sin(pitch),
        d * Math.cos(yaw) * Math.cos(pitch),
      ).applyQuaternion(q);
      camera.position.copy(target).add(offset);
      camera.up.copy(V(0, 1, 0).applyQuaternion(q));
      camera.lookAt(target);
    }
    paths.visible = showPaths && global;
    ascent(t);
    recovery?.(t);
    if (pad) pad.visible = !global;
    // A worldwide cloud mosaic cannot resolve an individual launch site at ground level.
    clouds.visible = global || track.h > 9000;
    atmosphere.visible = global || track.h > 120000;
    const darkness = global ? 1 : ease(track.h, 5000, 90000);
    stars.visible = darkness > 0.55;
    renderer.setClearColor(skyColor.copy(daySky).lerp(spaceSky, darkness), 1);
    scene.fog = global || recording || track.h >= 20000 ? null : chaseFog;
    if (scene.fog) {
      chaseFog.color.copy(skyColor);
      chaseFog.density = 0.00012 * (1 - ease(track.h, 1000, 20000));
    }
    const detail = global ? 0 : 1 - ease(track.h, 3500, 16000);
    if (ground) ground.visible = detail > 0;
    if (ground?.visible) {
      const uniforms = ground.material.uniforms;
      uniforms.haze.value.copy(skyColor);
      uniforms.density.value = scene.fog ? chaseFog.density : 0;
      uniforms.detail.value = detail;
    }
    drawScene(renderer, scene, camera);
    const base = vehicle.booster.position,
      tip = m.attached ? vehicle.booster : vehicle.upper;
    const labelPoint = V(0, m.attached ? 21 * mag : 6.3 * mag, 0)
      .applyQuaternion(tip.quaternion)
      .add(m.attached ? base : tip.position);
    const visible =
      global &&
      labelPoint.clone().normalize().dot(camera.position.clone().sub(labelPoint).normalize()) > 0;
    const projected = labelPoint.project(camera);
    return {
      anchor: visible ? { x: (projected.x + 1) / 2, y: (1 - projected.y) / 2 } : null,
      position: track,
      source: recording
        ? 'Recorded track'
        : t >= 54 && view !== 'booster'
          ? 'Two-body coast'
          : 'Authored position',
      magnification: mag,
    };
  }
  function dispose() {
    renderer.dispose();
    renderer.forceContextLoss();
    scene.traverse((o) => {
      o.geometry?.dispose();
    });
    map.dispose();
    cloud.dispose();
    ground?.material.dispose();
  }
  return { render, orbit, dispose };
}
