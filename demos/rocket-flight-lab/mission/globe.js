import * as T from '../vendor/three.module.min.js';
import { clamp, ease, makeRenderer, drawScene, size, orbitInput, surfaceLighting } from './scene.js';
import { earthModel, missionPosition, launchSite, landingSite, fromWorld, toWorld } from './world-state.js';
import { freeFlightPosition } from './free-flight.js';
import { buildVehicle, buildPlatform } from './vehicle.js';
import { buildAccessLane, towerFoot } from './site-layout.js';
import { siteImagery, siteSurface } from './site-surface.js';

export const cameraLimits = Object.freeze({ min: 8, max: 38_000_000 });
const globeCenterRange = 17_500_000;
const defaultPose = { yaw: -0.5, pitch: 0.29, distance: 55 };
const V = (...args) => new T.Vector3(...args);
const rad = Math.PI / 180, { a, f } = earthModel, b = a * (1 - f), e2 = f * (2 - f);
const skyOrder = siteImagery.length + 1;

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

function atmosphereShell(daylight) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { strength: { value: 0 }, sunlight: { value: daylight } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 normalEye, toEye;
      varying float lit;
      uniform vec3 sunlight;
      void main(){
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        normalEye = normalMatrix * normal;
        toEye = -mvPosition.xyz;
        lit = dot(normal, sunlight);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float strength;
      varying vec3 normalEye, toEye;
      varying float lit;
      void main(){
        #include <logdepthbuf_fragment>
        float rim = pow(1. - clamp(dot(normalize(normalEye), normalize(toEye)), 0., 1.), 2.8);
        float sunlight = smoothstep(-.2, .45, lit);
        gl_FragColor = vec4(.22, .57, 1., strength * rim * sunlight);
      }`,
  });
  const shell = new T.Mesh(ellipsoid(65000), material);
  shell.renderOrder = skyOrder + 1;
  return shell;
}

// A geographic graticule gives the photographic globe a latitude/longitude reference.
function geographicGrid() {
  const lines = [];
  const sample = (lat, lon) => toWorld(lat, lon, 5800);
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let lon = -180; lon < 180; lon += 2) lines.push(...sample(lat, lon), ...sample(lat, lon + 2));
  }
  for (let lon = -180; lon < 180; lon += 30) {
    for (let lat = -90; lat < 90; lat += 2) lines.push(...sample(lat, lon), ...sample(lat + 2, lon));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
  const mesh = new T.LineSegments(geometry, new T.LineBasicMaterial({
    color: 0xc7e0e4, transparent: true, depthWrite: false, opacity: 0,
  }));
  mesh.renderOrder = skyOrder + 1;
  return mesh;
}

function trace(parent, samples, key, color) {
  const origin = V(...launchSite.point);
  const points = samples.map(sample => V(...sample[key].point).sub(origin));
  const geometry = new T.BufferGeometry().setFromPoints(points);
  const whole = new T.Line(geometry, new T.LineDashedMaterial({
    color, dashSize: 25000, gapSize: 14000, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  whole.computeLineDistances();
  const traveled = new T.Line(geometry.clone(), new T.LineBasicMaterial({ color, transparent: true, depthWrite: false }));
  const positions = traveled.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  let previousTip = 0;
  // The air tracks sit in front of the transparent photographic overlays.
  // Depth testing still hides them behind the Earth and solid vehicle meshes.
  whole.renderOrder = traveled.renderOrder = skyOrder + 2;
  parent.add(whole, traveled);
  return (time, opacity, currentPoint) => {
    whole.material.opacity = opacity * 0.45;
    traveled.material.opacity = opacity;
    // Keep the sampled route intact behind the moving endpoint, even on a seek.
    const tip = Math.ceil(clamp(time / 60) * (points.length - 1));
    if (tip !== previousTip) positions.copyAt(previousTip, geometry.attributes.position, previousTip);
    positions.setXYZ(tip, currentPoint[0] - origin.x, currentPoint[1] - origin.y, currentPoint[2] - origin.z);
    positions.needsUpdate = true;
    traveled.geometry.setDrawRange(0, tip + 1);
    previousTip = tip;
  };
}

function flightTraces(parent, positionAt) {
  const samples = Array.from({ length: 301 }, (_, i) => positionAt(i / 5));
  const group = new T.Group();
  parent.add(group);
  return {
    group,
    upper: trace(group, samples, 'upper', 0xff9966),
    booster: trace(group, samples, 'booster', 0x87e6bf),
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
  const daylight = V(-.77, .30, .56).normalize(), shades = [];
  for (let i = 0; i < normals.count; i++) {
    const cosine = normals.getX(i) * daylight.x + normals.getY(i) * daylight.y + normals.getZ(i) * daylight.z;
    const shade = .055 + .945 * Math.max(0, cosine);
    shades.push(shade, shade, shade);
  }
  globeGeometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  const earth = new T.Mesh(globeGeometry, new T.MeshBasicMaterial({ map: base, vertexColors: true }));
  const cloudGeometry = ellipsoid(3800);
  cloudGeometry.setAttribute('color', globeGeometry.getAttribute('color'));
  const cloudLayer = new T.Mesh(cloudGeometry, new T.MeshBasicMaterial({
    color: 0xffffff, vertexColors: true, alphaMap: clouds, transparent: true, opacity: 0, depthWrite: false,
  }));
  cloudLayer.renderOrder = skyOrder;
  const atmosphere = atmosphereShell(daylight), graticule = geographicGrid();
  planet.add(earth, cloudLayer, atmosphere, graticule);
  scene.add(planet);

  const cape = new T.Group();
  const surfaces = photos.map((photo, i) => siteSurface(photo, siteImagery[i], launchSite, i));
  cape.add(...surfaces);
  const launch = buildPlatform(false), landing = buildPlatform(true);
  launch.quaternion.copy(frameAt(launchSite));
  landing.quaternion.copy(frameAt(landingSite));
  // The Cape group is centered at launchSite, with axes parallel to the Earth-fixed frame.
  const padOffset = V(...landingSite.point).sub(V(...launchSite.point));
  const lane = buildAccessLane(padOffset.clone().applyQuaternion(launch.quaternion.clone().invert()));
  launch.add(lane);
  landing.position.copy(padOffset);
  cape.add(launch, landing);
  scene.add(cape);

  scene.add(new T.AmbientLight(0xd6e3ef, 0.86));
  const sun = new T.DirectionalLight(0xfff0d7, 2.4);
  sun.position.set(2, 1.6, 2.7);
  scene.add(sun);
  // Soft reflected daylight makes the dark shell legible against the Atlantic.
  const reflectedLight = new T.DirectionalLight(0xd9eaff, 1.8);
  reflectedLight.position.set(-1.3, 0.35, 0.7).applyQuaternion(frameAt(launchSite));
  scene.add(reflectedLight);
  const vehicle = buildVehicle();
  scene.add(vehicle.root);
  const traces = new Map();
  let displayedTraces;
  const orbit = orbitInput(canvas, redraw, defaultPose, cameraLimits);
  const sky = new T.Color(0xa8bfd0), space = new T.Color(0x03070e), background = new T.Color();
  scene.fog = new T.FogExp2(sky, 0);
  const siteMid = V(...launchSite.point).addScaledVector(padOffset, .5);
  const midpointFix = { ...fromWorld(siteMid.toArray()), h: 0, point: siteMid.toArray() };

  function render(time, showPaths = true, focus = 'booster', flightMode = 'illustrated') {
    const aspect = size(renderer, camera);
    const physics = flightMode === 'physics';
    const positionAt = physics ? freeFlightPosition : missionPosition;
    const state = positionAt(time), { distance, yaw, pitch } = orbit.state;
    const boosterPos = V(...state.booster.point), upperPos = V(...state.upper.point);
    const booster = vehicle.booster, upper = vehicle.upper;
    const boosterFrame = frameAt(state.booster);
    const boosterMidpoint = 6.8, upperMidpoint = 2.6, jointHeight = 13.6;
    booster.quaternion.copy(boosterFrame);
    booster.rotateZ(state.boosterAngle);
    upper.quaternion.copy(frameAt(state.upper));
    upper.rotateZ(state.upperAngle);
    if (physics) {
      // The integrator returns body centers. Mesh coordinates start at the
      // base of each stage, so the offsets rotate with their respective bodies.
      boosterPos.sub(V(0, boosterMidpoint, 0).applyQuaternion(booster.quaternion));
      upperPos.sub(V(0, upperMidpoint, 0).applyQuaternion(upper.quaternion));
    } else {
      if (!state.attached && state.booster.h > 0) {
        const axialCenter = V(0, boosterMidpoint, 0);
        const centerShift = axialCenter.clone().applyQuaternion(boosterFrame)
          .sub(axialCenter.applyQuaternion(booster.quaternion));
        boosterPos.addScaledVector(centerShift, ease(time, 17, 19));
      }
      upperPos.add(V(0, state.jointOffset, 0).applyQuaternion(upper.quaternion));
    }
    vehicle.articulate({
      leg: state.legs, fin: state.fins, cover: state.fairing,
      boosterFire: state.boosterLight, upperFire: state.upperLight, time: state.seconds,
    });

    const onBooster = focus === 'booster';
    const track = focus === 'site' ? midpointFix : onBooster ? state.booster : state.upper;
    const localFrame = frameAt(track);
    // Keep both stages framed together while they are close, then follow the
    // selected body. This offset moves the camera only.
    const releaseFraming = physics ? ease(upperPos.distanceTo(boosterPos), jointHeight, 36) : ease(time, 17, 20);
    const stackCenter = onBooster ? 10.5 : 10.5 - (physics ? jointHeight : state.jointOffset);
    const stageCenter = onBooster ? boosterMidpoint : upperMidpoint;
    const aimHeight = T.MathUtils.lerp(stackCenter, stageCenter, releaseFraming);
    const center = focus === 'site' ? siteMid.clone() : (onBooster ? boosterPos : upperPos).clone().add(
      V(0, aimHeight, 0).applyQuaternion(onBooster ? booster.quaternion : upper.quaternion),
    );
    // With increasing distance the viewing angle rises continuously above the local horizon.
    // Only beyond Earth's radius does the look-at point move toward the planetary centre.
    const rise = ease(Math.log(distance), Math.log(300), Math.log(6e6));
    let elevation = pitch + .77 * Math.cos(pitch) * rise;
    const aim = center.clone().multiplyScalar(1 - ease(distance, 4e6, globeCenterRange));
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
    const dark = 1 - Math.exp(-Math.max(0, cameraHeight) / 24000);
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
    atmosphere.material.uniforms.strength.value = .68 * ease(cameraHeight, 55000, 190000);
    atmosphere.visible = atmosphere.material.uniforms.strength.value > .001;
    graticule.material.opacity = .17 * ease(distance, 5e6, 12e6);
    graticule.visible = showPaths && graticule.material.opacity > .001;

    const lineOpacity = ease(Math.log(distance), Math.log(800), Math.log(6500));
    if (displayedTraces) displayedTraces.group.visible = false;
    if (showPaths && lineOpacity > 0) {
      if (!traces.has(positionAt)) traces.set(positionAt, flightTraces(cape, positionAt));
      displayedTraces = traces.get(positionAt);
      displayedTraces.group.visible = true;
      displayedTraces.upper(time, lineOpacity, state.upper.point);
      displayedTraces.booster(time, lineOpacity, state.booster.point);
    }
    drawScene(renderer, scene, camera);
    const projectAnchor = point => {
      const mark = point.clone().sub(eye).project(camera);
      if (Math.abs(mark.x) >= 1 || Math.abs(mark.y) >= 1 || mark.z < -1 || mark.z > 1 || !visibleFrom(eye, point)) return null;
      return { x: (mark.x + 1) / 2, y: (1 - mark.y) / 2 };
    };
    const showSiteLabels = distance <= 1200 && ((focus === 'site' && distance >= 140) ||
      (onBooster && state.legs > 0 && boosterPos.distanceToSquared(V(...landingSite.point)) < 800 ** 2));
    const siteAnchors = showSiteLabels ? {
      launch: projectAnchor(V(towerFoot.x, 15.2, towerFoot.z).applyQuaternion(launch.quaternion).add(V(...launchSite.point))),
      landing: projectAnchor(V(...landingSite.point)),
    } : null;
    if (siteAnchors) {
      // Move a bubble inward near an edge while leaving its leader on the 3D anchor.
      const width = canvas.clientWidth, height = canvas.clientHeight;
      for (const key of ['launch', 'landing']) {
        const anchor = siteAnchors[key];
        if (!anchor) continue;
        const x = anchor.x * width, y = anchor.y * height + (key === 'launch' ? -18 : 19);
        anchor.shiftX = clamp(x, 46, width - 46) - x;
        if (y < 12 || y > height - 12) siteAnchors[key] = null;
      }
      const { launch, landing } = siteAnchors;
      if (launch && landing && Math.abs((launch.x - landing.x) * width + launch.shiftX - landing.shiftX) < 90 &&
          Math.abs((launch.y - landing.y) * height - 37) < 24) siteAnchors.launch = null;
    }
    return {
      position: track, source: focus === 'site' ? 'Launch and landing site' : onBooster ? state.boosterPhase : state.upperPhase,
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
