import * as T from '../vendor/three.module.min.js';
import { clamp, ease, makeRenderer, drawScene, size, orbitInput, surfaceLighting } from './scene.js';
import { earthModel, missionPosition, launchSite, landingSite, fromWorld } from './world-state.js';
import { buildVehicle, buildPlatform } from './vehicle.js';
import { siteImagery, siteSurface } from './site-surface.js';

export const cameraLimits = Object.freeze({ min: 8, max: 38_000_000 });
const defaultPose = { yaw: -0.5, pitch: 0.29, distance: 55 };
const V = (...args) => new T.Vector3(...args);
const rad = Math.PI / 180, { a, f } = earthModel, b = a * (1 - f), e2 = f * (2 - f);

function frameAt(p) {
  const lat = p.lat * rad, lon = p.lon * rad;
  const up = V(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  const east = V(-Math.sin(lon), 0, -Math.cos(lon));
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(east, up, east.clone().cross(up)));
}

function ellipsoid(height = 0) {
  const geometry = new T.SphereGeometry(1, 256, 160), pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), n = a / Math.sqrt(1 - e2 * y * y);
    pos.setXYZ(i, (n + height) * pos.getX(i), (n * (1 - e2) + height) * y, (n + height) * pos.getZ(i));
  }
  geometry.computeBoundingSphere();
  return geometry;
}

function atmosphereShell() {
  const material = new T.ShaderMaterial({
    side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { strength: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 normalEye, toEye;
      void main(){
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        normalEye = normalMatrix * normal;
        toEye = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float strength;
      varying vec3 normalEye, toEye;
      void main(){
        #include <logdepthbuf_fragment>
        float rim = pow(max(0., 1. - abs(dot(normalize(normalEye), normalize(toEye)))), 8.);
        gl_FragColor = vec4(.14, .43, .93, strength * rim);
      }`,
  });
  const shell = new T.Mesh(ellipsoid(65000), material);
  shell.renderOrder = 5;
  return shell;
}

function trace(parent, key, color) {
  const points = Array.from({ length: 301 }, (_, i) =>
    V(...missionPosition(i / 5)[key].point).sub(V(...launchSite.point)));
  const geometry = new T.BufferGeometry().setFromPoints(points);
  const whole = new T.Line(geometry, new T.LineDashedMaterial({
    color, dashSize: 25000, gapSize: 14000, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  whole.computeLineDistances();
  const traveled = new T.Line(geometry.clone(), new T.LineBasicMaterial({ color, transparent: true, depthWrite: false }));
  parent.add(whole, traveled);
  return (time, opacity) => {
    whole.material.opacity = opacity * 0.45;
    traveled.material.opacity = opacity;
    traveled.geometry.setDrawRange(0, Math.floor(clamp(time / 60) * 300) + 1);
  };
}

// Test the ray in ellipsoid coordinates before drawing a HUD locator for a distant stage.
function visibleFrom(eye, point) {
  const c = V(eye.x / a, eye.y / b, eye.z / a);
  const ray = V(point.x / a, point.y / b, point.z / a).sub(c);
  const t = clamp(-c.dot(ray) / Math.max(ray.lengthSq(), 1e-20));
  return c.addScaledVector(ray, t).lengthSq() >= 1 - 2e-6;
}

export async function createGlobe(canvas, redraw) {
  const renderer = makeRenderer(canvas, { logarithmicDepthBuffer: true });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, 0.05, 90_000_000);
  scene.environment = surfaceLighting();
  const loader = new T.TextureLoader();
  const load = name => loader.loadAsync(new URL('../assets/earth/' + name + '.webp', import.meta.url).href);
  const [base, clouds, ...photos] = await Promise.all([
    load('surface'), load('clouds'), ...siteImagery.map(source => load(source.file)),
  ]);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const image of [base, ...photos]) {
    image.colorSpace = T.SRGBColorSpace;
    image.anisotropy = anisotropy;
  }
  const planet = new T.Group();
  const globeGeometry = ellipsoid(), normals = globeGeometry.attributes.normal;
  const daylight = V(2, 1.6, 2.7).normalize(), shades = [];
  for (let i = 0; i < normals.count; i++) {
    const cosine = normals.getX(i) * daylight.x + normals.getY(i) * daylight.y + normals.getZ(i) * daylight.z;
    const shade = .13 + .87 * ease(cosine, -.15, .48);
    shades.push(shade, shade, shade);
  }
  globeGeometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  const earth = new T.Mesh(globeGeometry, new T.MeshBasicMaterial({ map: base, vertexColors: true }));
  const cloudLayer = new T.Mesh(ellipsoid(3800), new T.MeshLambertMaterial({
    color: 0xffffff, alphaMap: clouds, transparent: true, opacity: 0, depthWrite: false,
  }));
  cloudLayer.renderOrder = 4;
  const atmosphere = atmosphereShell();
  planet.add(earth, cloudLayer, atmosphere);
  scene.add(planet);

  const cape = new T.Group();
  const surfaces = photos.map((photo, i) => siteSurface(photo, siteImagery[i], launchSite, i));
  cape.add(...surfaces);
  const launch = buildPlatform(false), landing = buildPlatform(true);
  launch.quaternion.copy(frameAt(launchSite));
  landing.quaternion.copy(frameAt(landingSite));
  // The Cape group is centered at launchSite, with axes parallel to the Earth-fixed frame.
  const padOffset = V(...landingSite.point).sub(V(...launchSite.point));
  landing.position.copy(padOffset);
  cape.add(launch, landing);
  scene.add(cape);

  scene.add(new T.AmbientLight(0xd6e3ef, 0.86));
  const sun = new T.DirectionalLight(0xfff0d7, 2.4);
  sun.position.set(2, 1.6, 2.7);
  scene.add(sun);
  const vehicle = buildVehicle();
  scene.add(vehicle.root);
  const paths = new T.Group();
  cape.add(paths);
  const ascent = trace(paths, 'upper', 0xff9966), recovery = trace(paths, 'booster', 0x87e6bf);
  const orbit = orbitInput(canvas, redraw, defaultPose, cameraLimits);
  const sky = new T.Color(0xa8bfd0), space = new T.Color(0x03070e), background = new T.Color();
  scene.fog = new T.FogExp2(sky, 0);
  const siteMid = V(...launchSite.point).addScaledVector(padOffset, .5);
  const midpointFix = { ...fromWorld(siteMid.toArray()), h: 0, point: siteMid.toArray() };

  function render(time, showPaths = true, focus = 'auto') {
    const aspect = size(renderer, camera);
    const state = missionPosition(time), { distance, yaw, pitch } = orbit.state;
    const boosterPos = V(...state.booster.point), upperPos = V(...state.upper.point);
    const booster = vehicle.booster, upper = vehicle.upper;
    const tilt = -.68 * ease(time, 3, 17);
    booster.quaternion.copy(frameAt(state.booster));
    booster.rotateZ(state.attached ? tilt : tilt * (1 - ease(time, 17, 25)) + 1.75 * Math.sin(Math.PI * ease(time, 17, 28)));
    upper.quaternion.copy(frameAt(state.upper));
    upper.rotateZ(tilt - .86 * ease(time, 17, 54));
    const joint = state.attached ? 1 : 1 - ease(time, 17, 18);
    upperPos.add(V(0, 13.6 * joint, 0).applyQuaternion(upper.quaternion));
    vehicle.articulate({
      leg: ease(time, 40, 45.8), fin: ease(time, 19, 23), cover: ease(time, 24, 29),
      boosterFire: time >= 3 && time < 16.4 ? 1 : time > 40 && time < 47 ? .42 : 0,
      upperFire: time >= 18 && time < 54 ? .7 : 0, time,
    });

    const onBooster = state.attached || focus === 'booster';
    const track = focus === 'site' ? midpointFix : onBooster ? state.booster : state.upper;
    const localFrame = frameAt(track);
    const center = focus === 'site' ? siteMid.clone() : (onBooster ? boosterPos : upperPos).clone().add(
      V(0, state.attached ? 10.5 : onBooster ? 6.8 : 2.6, 0).applyQuaternion(onBooster ? booster.quaternion : upper.quaternion),
    );
    // With increasing distance the viewing angle rises continuously above the local horizon.
    // Only beyond Earth's radius does the look-at point move toward the planetary centre.
    const rise = ease(Math.log(distance), Math.log(300), Math.log(6e6));
    let elevation = pitch + .77 * Math.cos(pitch) * rise;
    const aim = center.clone().multiplyScalar(1 - ease(distance, 8e6, 28e6));
    const sy = Math.sin(yaw), cy = Math.cos(yaw), eye = V();
    const placeEye = (angle) => eye.set(sy * Math.cos(angle), Math.sin(angle), cy * Math.cos(angle))
      .applyQuaternion(localFrame).multiplyScalar(distance).add(center);
    const belowGround = () => Math.hypot(eye.x / a, eye.y / b, eye.z / a) < 1 + 1 / a;
    placeEye(elevation);
    if (belowGround()) {
      // Tilt up to clear the ellipsoid while keeping the selected target range.
      let low = elevation, high = Math.PI / 2;
      for (let i = 0; i < 24; i++) {
        const middle = (low + high) / 2;
        placeEye(middle);
        if (belowGround()) low = middle;
        else high = middle;
      }
      elevation = high;
      placeEye(elevation);
    }
    const sp = Math.sin(elevation), cp = Math.cos(elevation);

    // All subtraction happens in double precision. The GPU always sees the eye at the origin,
    // the rocket and platforms in metres, and an ellipsoid of WGS 84 size.
    planet.position.copy(eye).negate();
    cape.position.set(...launchSite.point).sub(eye);
    booster.position.copy(boosterPos).sub(eye);
    upper.position.copy(upperPos).sub(eye);
    camera.position.set(0, 0, 0);
    camera.up.copy(V(-sy * sp, cp, -cy * sp).applyQuaternion(localFrame));
    camera.lookAt(aim.clone().sub(eye));
    camera.near = clamp(distance * .0005, .035, 500);
    camera.far = eye.length() + 2 * a;
    camera.fov = 2 * Math.atan(Math.tan(19 * rad) * Math.max(1, 1 / aspect)) / rad;
    camera.updateProjectionMatrix();
    const cameraHeight = fromWorld(eye.toArray()).h;
    const dark = ease(cameraHeight, 3000, 90000);
    renderer.setClearColor(background.copy(sky).lerp(space, dark), 1);
    scene.fog.color.copy(background);
    scene.fog.density = .00008 * (1 - ease(cameraHeight, 700, 16000)) / (1 + Math.max(cameraHeight, 0) / 1700);
    const rangeToCape = cape.position.length();
    surfaces.forEach((surface, i) => {
      const [start, end] = siteImagery[i].fade;
      const opacity = 1 - ease(rangeToCape, start, end);
      surface.material.uniforms.opacity.value = opacity;
      surface.visible = opacity > .001;
    });
    cloudLayer.material.opacity = .84 * ease(cameraHeight, 15000, 120000);
    cloudLayer.visible = cloudLayer.material.opacity > .001;
    atmosphere.material.uniforms.strength.value = .64 * ease(cameraHeight, 55000, 190000);
    atmosphere.visible = atmosphere.material.uniforms.strength.value > .001;

    const lineOpacity = ease(Math.log(distance), Math.log(800), Math.log(6500));
    paths.visible = showPaths && lineOpacity > 0;
    ascent(time, lineOpacity);
    recovery(time, lineOpacity);
    drawScene(renderer, scene, camera);
    const projectAnchor = point => {
      const mark = point.clone().sub(eye).project(camera);
      if (Math.abs(mark.x) >= 1 || Math.abs(mark.y) >= 1 || mark.z < -1 || mark.z > 1 || !visibleFrom(eye, point)) return null;
      return { x: (mark.x + 1) / 2, y: (1 - mark.y) / 2 };
    };
    const siteAnchors = focus === 'site' && distance >= 140 && distance <= 1200 ? {
      launch: projectAnchor(V(-3.1, 15.2, -1.95).applyQuaternion(launch.quaternion).add(V(...launchSite.point))),
      landing: projectAnchor(V(...landingSite.point)),
    } : null;
    return {
      position: track, source: time >= 54 && focus !== 'booster' && focus !== 'site' ? 'Two-body coast' : 'Authored position',
      distance, magnification: 1,
      anchor: focus !== 'site' && distance > 800 ? projectAnchor(center) : null, siteAnchors,
    };
  }
  function dispose() {
    renderer.dispose();
    renderer.forceContextLoss();
    scene.traverse(o => o.geometry?.dispose());
    for (const t of [base, clouds, ...photos]) t.dispose();
  }
  return { render, orbit, dispose };
}
