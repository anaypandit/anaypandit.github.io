import * as T from '../vendor/three.module.min.js';

import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { vehicleFinishes } from './vehicle-materials.js';

// Batch rigid surfaces by material. Hinges and independently articulated groups stay movable.
function batchRigidParts(parent, articulated = new Set()) {
  const batches = new Map();
  function collect(group, transform) {
    for (const part of group.children) {
      if (articulated.has(part)) {
        batchRigidParts(part, articulated);
        continue;
      }
      part.updateMatrix();
      const local = new T.Matrix4().multiplyMatrices(transform, part.matrix);
      if (part.isGroup) collect(part, local);
      if (!part.isMesh || part.isInstancedMesh || part.material.transparent) continue;
      if (!batches.has(part.material)) batches.set(part.material, []);
      batches.get(part.material).push({ part, local });
    }
  }
  collect(parent, new T.Matrix4());
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue;
    const surfaces = parts.map(({ part, local }) => part.geometry.clone().applyMatrix4(local));
    const combined = mergeGeometries(surfaces);
    if (combined) {
      for (const { part } of parts) {
        part.removeFromParent();
        part.geometry.dispose();
      }
      parent.add(new T.Mesh(combined, material));
    }
    surfaces.forEach((surface) => surface.dispose());
  }
}
// All exterior geometry is in meters. These shapes are visual assets.
export const dimensions = Object.freeze({ height: 21, boosterDiameter: 1.67, upperDiameter: 1.52 });
const paint = (color, metalness = 0.22, roughness = 0.52) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
const white = paint(0xe1e0d8),
  silver = paint(0xa8adaf, 0.68, 0.3),
  dark = paint(0x34383b, 0.46, 0.5);
const black = paint(0x24282c, 0.32, 0.65),
  copper = paint(0xb77751, 0.57, 0.38),
  orange = paint(0xde6c3c),
  lining = paint(0x847d69, 0.16, 0.82),
  titanium = paint(0x909495, 0.56, 0.44),
  glass = paint(0x253c50, 0.56, 0.22);
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function cyl(parent, low, high, rb, rt, material, open = false) {
  return mesh(
    parent,
    new T.CylinderGeometry(rt, rb, high - low, 48, 1, open),
    material,
    0,
    (low + high) / 2,
    0,
  );
}
function band(parent, height, r, material, thickness = 0.045) {
  // Annular trim keeps the opening visible when looking into a separated stage.
  const inner = r - Math.min(0.018, r * 0.055);
  const profile = [
    [inner, 0],
    [r, 0],
    [r, thickness],
    [inner, thickness],
  ];
  return mesh(
    parent,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      48,
    ),
    material,
    0,
    height,
    0,
  );
}
function box(parent, w, h, d, mat, x, y, z) {
  return mesh(parent, new T.BoxGeometry(w, h, d), mat, x, y, z);
}
function rod(parent, a, b, r, material) {
  const p = new T.Vector3(...a),
    q = new T.Vector3(...b),
    dir = q.clone().sub(p);
  const m = mesh(parent, new T.CylinderGeometry(r, r, dir.length(), 8), material);
  m.position.copy(p).lerp(q, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  return m;
}
function rivets(parent, r, rows) {
  const count = 24,
    group = new T.InstancedMesh(new T.SphereGeometry(0.028, 6, 4), silver, count * rows.length),
    matrix = new T.Matrix4();
  rows.forEach((y, j) => {
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count;
      matrix.makeTranslation(r * Math.sin(a), y, r * Math.cos(a));
      group.setMatrixAt(j * count + i, matrix);
    }
  });
  parent.add(group);
}
function engine(parent, base, scale) {
  const g = new T.Group();
  g.position.y = base;
  g.scale.setScalar(scale);
  parent.add(g);
  const outline = [
    [0.47, 0],
    [0.49, 0.05],
    [0.45, 0.14],
    [0.37, 0.38],
    [0.24, 0.65],
    [0.16, 0.86],
    [0.24, 1.03],
    [0.25, 1.2],
  ];
  const mat = paint(0x74655e, 0.6, 0.52);
  mat.side = T.DoubleSide;
  mesh(
    g,
    new T.LatheGeometry(
      outline.map(([r, y]) => new T.Vector2(r, y)),
      40,
    ),
    mat,
  );
  for (const [r, y] of outline.slice(1, -1)) band(g, y, r + 0.012, copper, 0.025);
  for (let j = 0; j < 8; j++) {
    const y = 0.16 + j * 0.065;
    const r = y < 0.38 ? 0.45 - ((y - 0.14) * 0.08) / 0.24 : 0.37 - ((y - 0.38) * 0.13) / 0.27;
    band(g, y, r + 0.008, j % 3 === 0 ? copper : dark, 0.016);
  }
  band(g, 0.012, 0.487, silver, 0.035);
  cyl(g, 0.78, 1.21, 0.16, 0.2, black);
  return g;
}
function makePlume(parent, y, width) {
  const group = new T.Group();
  parent.add(group);
  group.position.y = y;
  const points = [
    [0.65, 0],
    [0.95, -0.16],
    [1, -0.65],
    [0.74, -1.5],
    [0.62, -2.3],
    [0.23, -3.5],
    [0, -4.6],
  ];
  const geo = new T.LatheGeometry(
    points.map(([r, h]) => new T.Vector2(r * width, h * width * 2)),
    32,
  );
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 flameUv;
      varying vec3 viewNormal;
      varying vec3 toEye;
      void main() {
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        flameUv=uv;
        viewNormal=normalMatrix*normal;
        toEye=-mvPosition.xyz;
        gl_Position=projectionMatrix*mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 flameUv;
      varying vec3 viewNormal;
      varying vec3 toEye;
      uniform float clock;
      void main() {
        #include <logdepthbuf_fragment>
        float along=flameUv.y;
        float edge=abs(dot(normalize(viewNormal),normalize(toEye)));
        float filament=.78+.22*sin(62.83*flameUv.x+clock*9.+sin(along*29.-clock*8.));
        float opacity=(1.-smoothstep(.08,1.,along))*(.13+.62*edge)*filament;
        vec3 color=mix(vec3(.83,.92,1.),vec3(1.,.34,.085),smoothstep(0.,.77,along));
        gl_FragColor=vec4(color,opacity);
      }`,
  });
  mesh(group, geo, material);
  return { group, material };
}
function landingLeg(parent, angle) {
  const bearing = new T.Group();
  bearing.rotation.y = angle;
  parent.add(bearing);
  const pivot = new T.Group();
  pivot.position.set(0, 3.17, 0.806);
  bearing.add(pivot);
  box(pivot, 0.25, 0.22, 0.25, silver, 0, 0, 0);
  // At full extension the level shoe meets the recovery deck, 3 cm below the model datum.
  const end = [0, 3.8223, 0.13];
  const foot = new T.Group();
  foot.position.set(...end);
  pivot.add(foot);
  // A separate shoe hinge lets the deployed sole rest flat on the recovery deck.
  const shoe = mesh(foot, new T.CylinderGeometry(0.18, 0.24, 0.12, 8), dark);
  shoe.scale.set(1.16, 1, 0.86);
  box(foot, 0.29, 0.055, 0.19, dark, 0, 0.085, 0);
  for (const x of [-0.1, 0.1]) box(foot, 0.034, 0.034, 0.17, dark, x, 0.12, 0);
  const hinge = mesh(pivot, new T.CylinderGeometry(0.115, 0.115, 0.44, 12), titanium);
  hinge.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const anchor = [side * 0.2, 0, 0.015],
      middle = [side * 0.1, 2.12, 0.07];
    rod(pivot, anchor, middle, 0.083, dark);
    rod(pivot, middle, end, 0.05, titanium);
    rod(pivot, [side * 0.19, 0.36, 0.008], [side * 0.132, 1.69, 0.059], 0.094, black);
  }
  const panel = mesh(pivot, new T.CylinderGeometry(0.077, 0.218, 2.91, 4), black, 0, 1.6, 0.074);
  panel.scale.z = 0.54;
  box(pivot, 0.18, 0.11, 0.06, silver, 0, 0.31, 0.181);
  return { pivot, foot };
}
function gridFin(parent, angle) {
  const bearing = new T.Group();
  bearing.rotation.y = angle;
  parent.add(bearing);
  const pivot = new T.Group();
  pivot.position.set(0, 11.98, 0.825);
  bearing.add(pivot);
  const w = 0.6,
    h = 0.73;
  box(pivot, w, 0.045, 0.084, dark, 0, 0, 0);
  box(pivot, w, 0.045, 0.084, dark, 0, h, 0);
  for (let i = 0; i <= 4; i++) box(pivot, 0.03, h, 0.08, silver, -w / 2 + (w * i) / 4, h / 2, 0);
  for (let i = 1; i <= 3; i++) box(pivot, w, 0.027, 0.08, silver, 0, (i * h) / 4, 0);
  return pivot;
}
function fairing(parent, sign, finish) {
  const hinge = new T.Group();
  parent.add(hinge);
  hinge.position.y = 3.9;
  const shape = [
    [0.77, 0],
    [0.83, 0.11],
    [0.95, 0.29],
    [0.97, 0.41],
    [0.97, 1.46],
    [0.96, 1.69],
    [0.922, 1.94],
    [0.86, 2.17],
    [0.78, 2.38],
    [0.67, 2.6],
    [0.54, 2.81],
    [0.39, 3.01],
    [0.23, 3.22],
    [0.095, 3.39],
    [0.004, 3.5],
  ];
  const start = sign > 0 ? 0 : Math.PI;
  const surface = new T.LatheGeometry(
    shape.map(([r, h]) => new T.Vector2(r, h)),
    36,
    start,
    Math.PI,
  );
  const uv = surface.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * 0.5 + (sign > 0 ? 0 : 0.5), surface.attributes.position.getY(i) / 3.5);
  mesh(hinge, surface, finish);
  const inside = shape.map(([r, h]) => new T.Vector2(Math.max(0.002, r - 0.032), h));
  mesh(hinge, new T.LatheGeometry(inside.reverse(), 32, start, Math.PI), lining);
  for (const [r, h] of [
    [0.97, 0.48],
    [0.97, 1.44],
    [0.93, 1.88],
    [0.78, 2.38],
    [0.54, 2.81],
  ]) {
    const cross = [new T.Vector2(r - 0.052, h), new T.Vector2(r - 0.052, h + 0.038)];
    mesh(hinge, new T.LatheGeometry(cross.reverse(), 32, start, Math.PI), silver);
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i < shape.length - 1; i++) {
      const [r0, y0] = shape[i - 1],
        [r1, y1] = shape[i];
      rod(
        hinge,
        [sign * 0.006, y0, side * (r0 - 0.017)],
        [sign * 0.006, y1, side * (r1 - 0.017)],
        0.018,
        silver,
      );
    }
    for (const [r, h] of [
      [0.97, 0.72],
      [0.97, 1.32],
      [0.88, 2.1],
    ]) {
      box(hinge, 0.043, 0.105, 0.052, silver, sign * 0.026, h, side * (r - 0.029));
    }
  }
  return hinge;
}
function addPayload(upper, finishes) {
  const payload = new T.Group();
  payload.position.y = 4.1;
  upper.add(payload);
  cyl(payload, -0.16, 0.17, 0.5, 0.36, titanium);
  band(payload, 0.11, 0.43, black, 0.065);
  const blanket = new T.BoxGeometry(0.79, 0.99, 0.7, 8, 10, 7);
  const vertices = blanket.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    // Duplicate face-edge vertices receive the same relief, keeping the foil continuous.
    const fold = 0.012 * Math.sin(x * 78 + y * 29 + z * 41) * Math.cos(29 * x - 42 * y + 57 * z);
    vertices.setXYZ(i, x * (1 + fold), y * (1 + fold), z * (1 + fold));
  }
  blanket.computeVertexNormals();
  mesh(payload, blanket, finishes.blanket, 0, 0.67, 0);
  for (const side of [-1, 1]) {
    box(payload, 0.052, 0.92, 0.61, titanium, side * 0.423, 0.67, 0);
    const panel = mesh(payload, new T.PlaneGeometry(0.56, 0.84), finishes.cells, side * 0.452, 0.67, 0);
    panel.rotation.y = (side * Math.PI) / 2;
    box(payload, 0.06, 0.064, 0.66, dark, side * 0.421, 1.09, 0);
    box(payload, 0.061, 0.065, 0.66, dark, side * 0.421, 0.24, 0);
  }
  box(payload, 0.75, 0.065, 0.64, titanium, 0, 1.19, 0);
  mesh(payload, new T.CylinderGeometry(0.143, 0.163, 0.14, 24), black, 0.09, 1.29, -0.04);
  mesh(payload, new T.CylinderGeometry(0.117, 0.117, 0.012, 24), glass, 0.09, 1.365, -0.04);
  band(payload, 0.18, 0.39, copper, 0.025);
}
export function buildVehicle() {
  const root = new T.Group(),
    booster = new T.Group(),
    upper = new T.Group();
  root.add(booster, upper);
  // The upper-stage origin is at its lower exterior joint when assembled.
  upper.position.y = 13.6;
  const finishes = vehicleFinishes();
  engine(booster, 0.02, 1);
  cyl(booster, 0.55, 1.53, 0.68, 0.835, dark);
  cyl(booster, 1.53, 11.88, 0.835, 0.835, finishes.booster);
  cyl(booster, 11.88, 13.6, 0.835, 0.77, black, true);
  cyl(booster, 11.9, 11.95, 0.825, 0.825, silver);
  const skirtRadius = (y) => 0.68 + ((y - 0.55) * (0.835 - 0.68)) / (1.53 - 0.55);
  const interstageRadius = (y) => 0.835 - ((y - 11.88) * (0.835 - 0.77)) / (13.6 - 11.88);
  for (const y of [0.58, 0.78, 1.07, 1.48, 1.6, 4.82, 8.44, 11.78, 11.96, 13.43, 13.56]) {
    const radius = y < 1.53 ? skirtRadius(y) : y > 11.88 ? interstageRadius(y) : 0.835;
    band(booster, y, radius + 0.008, y < 1.53 ? dark : silver, 0.028);
  }
  for (let i = 0; i < 11; i++) {
    const y = 12.12 + i * 0.105;
    band(booster, y, interstageRadius(y) + 0.006, dark, 0.031);
  }
  rivets(booster, 0.837, [1.63, 4.86, 11.79]);
  for (const a of [1.59, 4.76]) {
    const rail = new T.Group();
    rail.rotation.y = a;
    booster.add(rail);
    box(rail, 0.1, 9.8, 0.078, silver, 0, 6.82, 0.832);
    for (const y of [2.65, 4.86, 6.2, 8.44, 10.3]) box(rail, 0.16, 0.07, 0.11, dark, 0, y, 0.833);
  }
  const legs = [],
    fins = [];
  for (let i = 0; i < 4; i++) {
    legs.push(landingLeg(booster, (i * Math.PI) / 2 + 0.46));
    fins.push(gridFin(booster, (i * Math.PI) / 2));
  }
  engine(upper, -1.11, 0.92);
  cyl(upper, -0.06, 3.9, 0.76, 0.76, finishes.upper);
  band(upper, 0.01, 0.768, silver, 0.09);
  band(upper, 0.2, 0.766, dark, 0.1);
  band(upper, 2.8, 0.77, orange, 0.2);
  band(upper, 3.85, 0.77, silver, 0.09);
  rivets(upper, 0.76, [0.35, 3.62]);
  const halves = [fairing(upper, -1, finishes.fairing), fairing(upper, 1, finishes.fairing)];
  addPayload(upper, finishes);
  const lowerFlame = makePlume(booster, 0.02, 0.62),
    upperFlame = makePlume(upper, -1.1, 0.54);
  function articulate({ leg = 0, fin = 0, cover = 0, boosterFire = 0, upperFire = 0, time = 0 }) {
    for (const { pivot, foot } of legs) {
      pivot.rotation.x = 0.03 + 2.47 * leg;
      foot.rotation.x = (1 - leg) * 1.42 - pivot.rotation.x;
    }
    fins.forEach((p) => (p.rotation.x = 0.04 + 1.4 * fin));
    halves.forEach((p, i) => {
      const s = i ? 1 : -1;
      p.position.set(s * cover * 6, 3.9 + cover * 0.45, -cover * 2);
      p.rotation.z = -s * cover * 1.05;
      p.visible = cover < 0.999;
    });
    for (const [plume, intensity] of [
      [lowerFlame, boosterFire],
      [upperFlame, upperFire],
    ]) {
      plume.group.visible = intensity > 0.001;
      plume.group.scale.y = intensity * (0.95 + 0.05 * Math.sin(time * 31));
      plume.material.uniforms.clock.value = time;
    }
  }
  const moving = new Set([booster, upper, ...fins, ...halves, lowerFlame.group, upperFlame.group]);
  for (const { pivot, foot } of legs) {
    moving.add(pivot);
    moving.add(foot);
  }
  batchRigidParts(root, moving);
  articulate({});
  return { root, booster, upper, articulate };
}
export function buildPlatform(isLanding) {
  const pad = new T.Group(),
    surface = paint(isLanding ? 0x4b5354 : 0x747673, 0.22, 0.82);
  const wellHalf = 0.92;
  if (isLanding) {
    box(pad, 25, 1.1, 18, surface, 0, -0.58, 0);
  } else {
    // The pad surrounds an open recess, leaving daylight below the bell.
    const slab = 5.5 - wellHalf, center = wellHalf + slab / 2;
    for (const side of [-1, 1]) {
      box(pad, slab, 1.1, 11, surface, side * center, -0.58, 0);
      box(pad, wellHalf * 2, 1.1, slab, surface, 0, -0.58, side * center);
    }
    box(pad, wellHalf * 2, 0.12, wellHalf * 2, dark, 0, -1.05, 0);
    for (let i = 0; i < 4; i++) {
      const support = new T.Group();
      support.rotation.y = Math.PI / 4 + i * Math.PI / 2;
      pad.add(support);
      box(support, 0.48, 0.12, 0.58, dark, 0, 0.03, 1.69);
      box(support, 0.33, 0.54, 0.38, silver, 0, 0.32, 1.62);
      box(support, 0.33, 0.14, 1.14, orange, 0, 0.45, 1.17);
      box(support, 0.30, 0.05, 0.20, dark, 0, 0.525, 0.70);
    }
  }
  const color = isLanding ? 0xf1d49c : 0xbbc3c2;
  const ring = mesh(
    pad,
    new T.RingGeometry(isLanding ? 5 : 3, isLanding ? 5.13 : 3.1, 80),
    new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
    0,
    -0.014,
    0,
  );
  ring.rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) {
    box(pad, 0.11, 0.025, isLanding ? 16 : 8, orange, s * (isLanding ? 11.2 : 4.65), -0.008, 0);
    if (isLanding) {
      box(pad, 2, 0.75, 2.7, white, s * 10, 0.35, -6);
      box(pad, 1.6, 0.25, 2.1, dark, s * 10, 0.85, -6);
    }
  }
  // The launch apron and recovery deck carry visible seams, edge lights, access stairs, and railings.
  const deckY = -0.015,
    halfW = isLanding ? 12.5 : 5.5,
    halfD = isLanding ? 9 : 5.5;
  const lineMat = paint(isLanding ? 0x636a6a : 0x585d5a, 0.12, 0.9);
  for (let i = -2; i <= 2; i++) {
    if (!isLanding && i === 0) {
      const segment = halfW - wellHalf, center = wellHalf + segment / 2;
      for (const side of [-1, 1]) {
        box(pad, 0.025, 0.009, segment, lineMat, 0, deckY, side * center);
        box(pad, segment, 0.009, 0.022, lineMat, side * center, deckY, 0);
      }
    } else {
      box(pad, 0.025, 0.009, halfD * 2, lineMat, (i * halfW) / 2.5, deckY, 0);
      box(pad, halfW * 2, 0.009, 0.022, lineMat, 0, deckY, (i * halfD) / 2.5);
    }
  }
  for (const side of [-1, 1]) {
    for (let j = -3; j <= 3; j++)
      box(pad, 0.1, 0.045, 0.44, silver, side * (halfW - 0.2), 0.01, (j * halfD) / 3.6);
    for (const end of [-1, 1]) {
      const x = side * (halfW - 0.25),
        z = end * (halfD - 0.3);
      box(pad, 0.14, 0.24, 0.14, black, x, 0.11, z);
      mesh(
        pad,
        new T.SphereGeometry(0.095, 10, 8),
        new T.MeshBasicMaterial({ color: 0xffad65 }),
        x,
        0.25,
        z,
      );
    }
  }
  if (isLanding) {
    const hull = paint(0x26363e, 0.42, 0.62);
    box(pad, 24.5, 0.68, 17.6, hull, 0, -1.43, 0);
    box(pad, 24.3, 0.16, 17.4, copper, 0, -1.79, 0);
    for (let j = -4; j <= 4; j++) {
      for (const sign of [-1, 1]) {
        const x = j * 2.6;
        box(pad, 0.045, 0.54, 0.045, silver, x, 0.24, sign * 8.7);
        if (j < 4) rod(pad, [x, 0.51, sign * 8.7], [x + 2.6, 0.51, sign * 8.7], 0.027, silver);
      }
    }
    for (let i = 0; i < 3; i++) box(pad, 0.75, 0.02, 0.07, white, (i - 1) * 0.85, 0.005, 1.2);
  } else {
    for (let i = 0; i < 4; i++)
      box(
        pad,
        2.3,
        0.23 + (3 - i) * 0.23,
        0.43,
        surface,
        2.8,
        -1.1 + (0.23 + (3 - i) * 0.23) / 2,
        5.6 + i * 0.4,
      );
    for (const x of [1.75, 3.85]) rod(pad, [x, 0.86, 5.39], [x, -0.12, 7.1], 0.037, orange);
  }
  if (!isLanding) {
    const tower = new T.Group();
    tower.position.set(-3.1, 0, -1.95);
    pad.add(tower);
    for (const x of [-0.48, 0.48])
      for (const z of [-0.48, 0.48]) box(tower, 0.13, 15.2, 0.13, silver, x, 7.6, z);
    for (let i = 0; i < 8; i++) {
      const a = i * 1.8,
        b = a + 1.8;
      for (const z of [-0.48, 0.48]) {
        rod(tower, [-0.48, a, z], [0.48, b, z], 0.05, silver);
        rod(tower, [0.48, a, z], [-0.48, b, z], 0.05, silver);
      }
      box(tower, 1.3, 0.14, 1.3, dark, 0, b, 0);
    }
    box(tower, 2.6, 0.23, 0.37, dark, 1.18, 10.3, 0);
    for (const y of [5.4, 10.8, 14.4]) {
      box(tower, 1.7, 0.085, 1.55, silver, 0, y + 0.1, 0);
      for (const x of [-0.8, 0.8])
        for (const z of [-0.7, 0.7]) box(tower, 0.038, 0.65, 0.038, silver, x, y + 0.45, z);
      for (const z of [-0.7, 0.7]) rod(tower, [-0.8, y + 0.78, z], [0.8, y + 0.78, z], 0.028, orange);
    }
    for (const z of [-0.35, 0.35]) rod(tower, [-0.62, 0.35, z], [-0.62, 14.6, z], 0.03, dark);
    for (let i = 0; i < 33; i++)
      rod(tower, [-0.62, i * 0.43 + 0.4, -0.35], [-0.62, i * 0.43 + 0.4, 0.35], 0.023, silver);
  }
  batchRigidParts(pad);
  return pad;
}
