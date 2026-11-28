import * as T from '../vendor/three.module.min.js';

import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

// Batch rigid surfaces by material. Hinges and independently articulated groups stay movable.
function batchRigidParts(parent) {
  for (const child of [...parent.children]) if (child.isGroup) batchRigidParts(child);
  const batches = new Map();
  for (const child of parent.children) {
    if (!child.isMesh || child.isInstancedMesh || child.material.transparent) continue;
    if (!batches.has(child.material)) batches.set(child.material, []);
    batches.get(child.material).push(child);
  }
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue;
    const surfaces = parts.map((part) => {
      part.updateMatrix();
      return part.geometry.clone().applyMatrix4(part.matrix);
    });
    const combined = mergeGeometries(surfaces);
    if (combined) {
      parent.remove(...parts);
      parent.add(new T.Mesh(combined, material));
      parts.forEach((p) => p.geometry.dispose());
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
  gold = paint(0xbd974d, 0.6, 0.37);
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
  return cyl(parent, height, height + thickness, r, r, material);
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
function bodyPaint() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1536;
  const g = c.getContext('2d');
  g.fillStyle = '#e6e4de';
  g.fillRect(0, 0, c.width, c.height);
  for (const y of [78, 300, 538, 840, 1100, 1442]) {
    g.fillStyle = '#999d9b';
    g.fillRect(0, y, 1024, 2);
    g.fillStyle = '#faf8ee';
    g.fillRect(0, y + 3, 1024, 2);
    g.fillStyle = '#a2a49f';
    for (let x = 10; x < 1024; x += 24) g.fillRect(x, y - 5, 2, 2);
  }
  g.fillStyle = '#db693b';
  g.fillRect(0, 102, 1024, 36);
  g.fillStyle = '#43494d';
  g.fillRect(0, 145, 1024, 6);
  for (const x of [130, 642]) {
    g.save();
    g.translate(x, 795);
    g.rotate(-Math.PI / 2);
    g.fillStyle = '#32393c';
    g.font = 'bold 69px sans-serif';
    g.fillText('MERIDIAN', 0, 0);
    g.restore();
    g.fillStyle = '#424747';
    g.font = 'bold 23px monospace';
    g.fillText('RFL / 02', x - 42, 948);
    g.fillRect(x - 42, 962, 103, 4);
    g.strokeStyle = '#696e6b';
    g.lineWidth = 2;
    g.strokeRect(x - 26, 1198, 64, 78);
    g.fillStyle = '#bd693d';
    g.fillRect(x - 24, 1200, 60, 9);
    g.save();
    g.translate(x + 77, 420);
    g.fillStyle = '#474c4b';
    for (let j = 0; j < 9; j++) g.fillRect(0, j * 6, j % 2 ? 23 : 37, 2);
    g.restore();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return new T.MeshStandardMaterial({ map: tex, roughness: 0.49, metalness: 0.15 });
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
    vertexShader:
      'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
    varying vec2 vUv;uniform float clock;
    void main(){float tip=1.-vUv.y;float f=.6+.4*sin(vUv.x*62.83+clock*17.+sin(vUv.y*45.-clock*11.));
    vec3 c=mix(vec3(1.,.19,.035),vec3(.86,.91,1.),pow(tip,2.));float alpha=tip*(.44+.38*f);
    gl_FragColor=vec4(c,alpha);}`,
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
  const end = [0, 4.02, 0.13];
  rod(pivot, [-0.2, 0, 0], end, 0.08, dark);
  rod(pivot, [0.2, 0, 0], end, 0.08, dark);
  rod(pivot, [0, 0.68, -0.02], [0, 3.84, 0.12], 0.047, silver);
  const panel = mesh(pivot, new T.CylinderGeometry(0.085, 0.23, 3.1, 4), black, 0, 1.79, 0.07);
  panel.scale.z = 0.43;
  box(pivot, 0.42, 0.13, 0.36, dark, ...end);
  return pivot;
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
function fairing(parent, sign) {
  const hinge = new T.Group();
  parent.add(hinge);
  hinge.position.y = 3.9;
  const shape = [
    [0.77, 0],
    [0.97, 0.38],
    [0.97, 1.52],
    [0.94, 1.87],
    [0.82, 2.27],
    [0.63, 2.68],
    [0.4, 3.03],
    [0.12, 3.39],
    [0.005, 3.5],
  ];
  const shell = white.clone();
  shell.side = T.DoubleSide;
  mesh(
    hinge,
    new T.LatheGeometry(
      shape.map(([r, h]) => new T.Vector2(r, h)),
      32,
      sign > 0 ? 0 : Math.PI,
      Math.PI,
    ),
    shell,
  );
  const rim = new T.LatheGeometry(
    [new T.Vector2(0.966, 0.42), new T.Vector2(0.973, 0.55)],
    32,
    sign > 0 ? 0 : Math.PI,
    Math.PI,
  );
  mesh(hinge, rim, orange);
  return hinge;
}
export function buildVehicle() {
  const root = new T.Group(),
    booster = new T.Group(),
    upper = new T.Group();
  root.add(booster, upper);
  // The upper-stage origin is at its lower exterior joint when assembled.
  upper.position.y = 13.6;
  engine(booster, 0.02, 1);
  cyl(booster, 0.55, 1.53, 0.68, 0.835, dark);
  cyl(booster, 1.53, 11.88, 0.835, 0.835, bodyPaint());
  cyl(booster, 11.88, 13.6, 0.835, 0.77, black, true);
  cyl(booster, 11.9, 11.95, 0.825, 0.825, silver);
  for (const y of [0.58, 0.78, 1.07, 1.48, 1.6, 4.82, 8.44, 11.78, 11.96, 13.43, 13.56])
    band(booster, y, y >= 13.4 ? 0.777 : 0.84, y < 1.53 ? dark : silver, 0.033);
  for (let i = 0; i < 11; i++) band(booster, 12.12 + i * 0.105, 0.829 - i * 0.0037, dark, 0.035);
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
  cyl(upper, -0.06, 3.9, 0.76, 0.76, white);
  band(upper, 0.01, 0.768, silver, 0.09);
  band(upper, 0.2, 0.766, dark, 0.1);
  band(upper, 2.8, 0.77, orange, 0.2);
  band(upper, 3.85, 0.77, silver, 0.09);
  rivets(upper, 0.76, [0.35, 3.62]);
  const halves = [fairing(upper, -1), fairing(upper, 1)];
  const payload = new T.Group();
  payload.position.y = 4.1;
  upper.add(payload);
  cyl(payload, -0.1, 0.18, 0.46, 0.4, silver);
  box(payload, 0.81, 0.99, 0.72, gold, 0, 0.65, 0);
  for (const side of [-1, 1]) {
    box(payload, 0.04, 0.86, 0.62, black, side * 0.42, 0.68, 0);
    box(payload, 0.58, 0.04, 0.51, silver, 0, 1.17, 0);
  }
  const lowerFlame = makePlume(booster, 0.02, 0.62),
    upperFlame = makePlume(upper, -1.1, 0.54);
  function articulate({ leg = 0, fin = 0, cover = 0, boosterFire = 0, upperFire = 0, time = 0 }) {
    legs.forEach((p) => (p.rotation.x = 0.03 + 2.47 * leg));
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
  batchRigidParts(root);
  articulate({});
  return { root, booster, upper, articulate };
}
export function buildPlatform(isLanding) {
  const pad = new T.Group(),
    surface = paint(isLanding ? 0x4b5354 : 0x747673, 0.22, 0.82);
  box(pad, isLanding ? 25 : 11, 1.1, isLanding ? 18 : 11, surface, 0, -0.58, 0);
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
  for (let i = -2; i <= 2; i++) box(pad, 0.025, 0.009, halfD * 2, lineMat, (i * halfW) / 2.5, deckY, 0);
  for (let i = -2; i <= 2; i++) box(pad, halfW * 2, 0.009, 0.022, lineMat, 0, deckY, (i * halfD) / 2.5);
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
