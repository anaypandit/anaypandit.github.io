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
// The exhibit uses an illustrative pad on the Cape Canaveral headland. Its authored
// eastbound route crosses the Atlantic on a compressed replay clock.
export const launchSite = Object.freeze(location(28.46, -80.55, 0));
export const landingSite = Object.freeze(location(28.4592, -80.551, 0));
const start = [launchSite.lat, launchSite.lon, launchSite.h],
  finish = [landingSite.lat, landingSite.lon, landingSite.h],
  split = [28.51, -80.03, 68000],
  orbitStart = [29, -59.55, 365000];
const joined = [
  [0, ...start],
  [3, ...start],
  [6, 28.46, -80.548, 900],
  [11, 28.47, -80.44, 19000],
  [17, ...split],
];
const upperKeys = [
  [17, ...split],
  [26, 28.63, -77.95, 143000],
  [37, 28.86, -72.65, 255000],
  [47, 28.98, -65.45, 337000],
  [54, ...orbitStart],
];
const returnKeys = [
  [17, ...split],
  [24, 28.54, -79.75, 78000],
  [35, 28.49, -80.36, 34000],
  [41, 28.465, -80.525, 2700],
  [45, landingSite.lat, landingSite.lon, 42],
  [47, ...finish],
  [60, ...finish],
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
