import * as T from '../vendor/three.module.min.js';

// Visual site furniture in the exhibit's local east/south frame, in metres.
export const towerFoot = Object.freeze({ x: -6.2, z: -4.4 });
const slab = new T.MeshStandardMaterial({ color: 0xa9aaa3, roughness: 0.96 });
const gravel = new T.MeshStandardMaterial({ color: 0x87867e, roughness: 1 });
const asphalt = new T.MeshStandardMaterial({ color: 0x62615c, roughness: 0.96 });
const paint = new T.MeshStandardMaterial({ color: 0xd8d0ac, roughness: 0.87 });

function pavedTop(perimeter, material, height, hole) {
  const shape = new T.Shape(perimeter.map(([x, z]) => new T.Vector2(x, -z)));
  if (hole) shape.holes.push(new T.Path(hole.map(([x, z]) => new T.Vector2(x, -z))));
  const geometry = new T.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const surface = new T.Mesh(geometry, material);
  surface.position.y = height;
  return surface;
}

function concreteTexture() {
  if (slab.map) return;
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let seed = 8191;
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const joint = x < 2 || z < 2;
    const tone = (joint ? 169 : 239) + (seed / 4294967296 - 0.5) * 20
      + 3 * Math.cos(z * 2 * Math.PI / size);
    const i = (z * size + x) * 4;
    pixels.set([tone, tone, tone, 255], i);
  }
  const texture = new T.DataTexture(pixels, size, size);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.repeat.set(1 / 6, 1 / 6);
  texture.needsUpdate = true;
  slab.map = texture;
  slab.needsUpdate = true;
}

function landingSlab() {
  const geometry = new T.RingGeometry(0, 17.6, 80, 12);
  geometry.rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes, colors = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    uv.setXY(i, x, -z);
    // Slightly darker, mottled concrete across the repeatedly used center.
    const wear = Math.exp(-(x * x + z * z) / 38) * (0.39 + 0.06 * Math.sin(x + 0.6 * z));
    colors.push(1 - wear, 1 - wear, 1 - wear);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const material = slab.clone();
  material.vertexColors = true;
  const surface = new T.Mesh(geometry, material);
  surface.position.y = -0.03;
  return surface;
}

function stripeRing(inner, outer) {
  const ring = new T.Mesh(new T.RingGeometry(inner, outer, 96), paint);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.016;
  return ring;
}

export function buildHardstand(landing) {
  concreteTexture();
  const group = new T.Group();
  if (landing) {
    // A low earth shoulder rises directly from the aerial terrain to the slab.
    const shoulder = new T.Mesh(new T.CylinderGeometry(17.9, 20.2, 1.15, 80), gravel);
    shoulder.position.y = -0.635;
    group.add(shoulder, landingSlab(), stripeRing(12.15, 12.39));
    const ticks = [];
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, dx = Math.cos(a), dz = Math.sin(a);
      ticks.push(pavedTop([[8.6,-0.12],[11.1,-0.12],[11.1,0.12],[8.6,0.12]]
        .map(([r, w]) => [r * dx - w * dz, r * dz + w * dx]), paint, -0.014));
    }
    group.add(...ticks);
  } else {
    const edges = [[-23,-16],[-17,-22],[18,-22],[23,-17],[23,13],[16,20],[-18,20],[-23,15]];
    // The opening under the stand lets the raised launch table keep its recessed center.
    const opening = [[-1,-1],[-1,1],[1,1],[1,-1]];
    group.add(pavedTop(edges.map(([x,z]) => [x * 1.07, z * 1.07]), gravel, -1.01),
      pavedTop(edges, slab, -0.87, opening));
  }
  return group;
}

// A curved, unmarked access lane joins the paved shoulders wherever the two
// exhibit pads are positioned. Its edges terminate beneath the hardstands.
export function buildAccessLane(landingOffset) {
  const end = new T.Vector2(landingOffset.x, landingOffset.z);
  const normal = new T.Vector2(-end.y, end.x).normalize();
  const start = normal.clone().multiplyScalar(8);
  const mid = end.clone().multiplyScalar(0.45).addScaledVector(normal, 14);
  const curve = new T.QuadraticBezierCurve(start, mid, end);
  const samples = 28, edges = [[], []], shoulders = [[], []];
  for (let n = 0; n <= samples; n++) {
    const point = curve.getPoint(n / samples), tangent = curve.getTangent(n / samples);
    const side = new T.Vector2(-tangent.y, tangent.x);
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1;
      edges[i].push(point.clone().addScaledVector(side, 2.9 * sign).toArray());
      shoulders[i].push(point.clone().addScaledVector(side, 3.8 * sign).toArray());
    }
  }
  const lane = new T.Group();
  lane.add(pavedTop(shoulders[0].concat(shoulders[1].reverse()), gravel, -1.04),
    pavedTop(edges[0].concat(edges[1].reverse()), asphalt, -0.965));
  return lane;
}
