// WGS 84 geometry and Earth-fixed replay coordinates. Scene axes are X, Z, -Y of ECEF.
export const earthModel = Object.freeze({
  a: 6378137,
  f: 1 / 298.257223563,
  omega: 7.292115e-5,
  mu: 3.986004418e14,
});
const { a, f, omega, mu } = earthModel,
  e2 = f * (2 - f),
  rad = Math.PI / 180;
export function toWorld(lat, lon, h) {
  const p = lat * rad,
    l = lon * rad,
    s = Math.sin(p),
    c = Math.cos(p),
    n = a / Math.sqrt(1 - e2 * s * s);
  return [(n + h) * c * Math.cos(l), (n * (1 - e2) + h) * s, -(n + h) * c * Math.sin(l)];
}
export function fromWorld([x, y, z]) {
  const rho = Math.hypot(x, z),
    l = Math.atan2(-z, x);
  if (rho < 1e-6) return { lat: Math.sign(y) * 90, lon: 0, h: Math.abs(y) - a * (1 - f) };
  let p = Math.atan2(y, rho * (1 - e2));
  for (let i = 0; i < 7; i++) {
    const s = Math.sin(p),
      n = a / Math.sqrt(1 - e2 * s * s);
    p = Math.atan2(y + e2 * n * s, rho);
  }
  const s = Math.sin(p),
    c = Math.cos(p);
  return { lat: p / rad, lon: l / rad, h: rho * c + y * s - a * Math.sqrt(1 - e2 * s * s) };
}
export function location(lat, lon, h) {
  return { lat, lon, h, point: toWorld(lat, lon, h) };
}
// The exhibit starts at a rounded regional point in inland Gujarat. The location and
// route are fictional. The named OmSpace offices and AROM flight site are separate.
const start = [22, 71, 0],
  split = [22.4, 71.4, 68000],
  orbitStart = [28, 92, 365000];
const joined = [
  [0, ...start],
  [3, ...start],
  [6, 22.002, 71.001, 900],
  [11, 22.1, 71.08, 19000],
  [17, ...split],
];
const upperKeys = [
  [17, ...split],
  [26, 23.7, 73.6, 143000],
  [37, 25.8, 78.9, 255000],
  [47, 27.4, 86.1, 337000],
  [54, ...orbitStart],
];
const returnKeys = [
  [17, ...split],
  [24, 22.6, 71.7, 78000],
  [35, 22.15, 71.1, 34000],
  [41, 22.02, 71.02, 2700],
  [45, start[0], start[1], 42],
  [47, ...start],
  [60, ...start],
];
function interpolate(points, t) {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < t) i++;
  const p = points[i - 1],
    q = points[i],
    f = Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0])));
  return location(...[1, 2, 3].map((k) => p[k] + (q[k] - p[k]) * f));
}
// Analytic, unpowered circular coast in inertial space. Rotate back to the Earth-fixed frame.
export function circularCoast(seconds) {
  const [lat, lon, h] = orbitStart,
    p = toWorld(lat, lon, h),
    r = Math.hypot(...p);
  const angle = seconds * Math.sqrt(mu / r ** 3),
    l = lon * rad;
  const tangent = [-Math.sin(l), 0, -Math.cos(l)];
  const inertial = p.map((value, i) => value * Math.cos(angle) + r * tangent[i] * Math.sin(angle));
  const s = Math.sin(-omega * seconds),
    c = Math.cos(-omega * seconds);
  const point = [c * inertial[0] + s * inertial[2], inertial[1], -s * inertial[0] + c * inertial[2]];
  return { ...fromWorld(point), point };
}
export function missionPosition(t) {
  const attached = t < 17,
    shared = attached ? interpolate(joined, t) : null;
  return {
    upper: shared || (t < 54 ? interpolate(upperKeys, t) : circularCoast((t - 54) * 12)),
    booster: shared || interpolate(returnKeys, t),
    attached,
    source: t >= 54 ? 'Two-body coast' : 'Authored position',
  };
}
export function geoTrack(rows) {
  // Follow the nearer arc across the date line. Samples retain their original coordinates.
  return (t) => {
    let lo = 0,
      hi = rows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (rows[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    const b = rows[lo],
      a = rows[Math.max(0, lo - 1)],
      mix = a === b ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    const delta = ((b.lon - a.lon + 540) % 360) - 180,
      lon = ((a.lon + mix * delta + 540) % 360) - 180;
    const p = location(
      a.lat + (b.lat - a.lat) * mix,
      lon,
      a.geoHeight + (b.geoHeight - a.geoHeight) * mix,
    );
    return { upper: p, booster: p, attached: true, source: 'Recorded track' };
  };
}
