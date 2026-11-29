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
// The regional map marks the centre of the fictional exhibit. The two hardstands
// are laid out in its local east/north frame, independently of real pad coordinates.
const siteCentre = location(28.46, -80.55, 0);
export function offsetFix(origin, east, north, height) {
  const sinLat = Math.sin(origin.lat * rad);
  const w = Math.sqrt(1 - e2 * sinLat * sinLat);
  const meridionalRadius = a * (1 - e2) / w ** 3;
  const parallelRadius = a * Math.cos(origin.lat * rad) / w;
  return location(origin.lat + north / (meridionalRadius * rad),
    origin.lon + east / (parallelRadius * rad), height);
}
export const launchSite = Object.freeze(offsetFix(siteCentre, -105, 42, 0));
export const landingSite = Object.freeze(offsetFix(siteCentre, 73, -24, 0));
const orbitStart = [29, -59.55, 365000];

function smooth(t, start, end) {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x ** 3 * (10 + x * (-15 + 6 * x));
}

// Release plays at real time. Long stretches of flight pass more quickly on
// either side, with continuous clock speed across the transitions.
export function flightSeconds(t) {
  const coastClock = Math.max(0, t - 48);
  const x = Math.min(1, coastClock / 6);
  const extraCoast = 6 * (x ** 3 - 0.5 * x ** 4) + Math.max(0, coastClock - 6);
  return Math.max(0, t - 3) + 76 * smooth(t, 4, 16) + 205 * smooth(t, 24, 46) + 11 * extraCoast;
}

// Constant net acceleration is a classroom approximation for the joined stack.
// The unpowered interval starts from that same position and velocity. Distances
// are metres and this clock uses model seconds, independently of playback speed.
const liftAcceleration = 11, driftAcceleration = 2.4, gravity = 9.80665;
const release = flightSeconds(17), releaseTilt = -0.46;
function localMotion(seconds, separationSpeed = 0) {
  const powered = Math.min(seconds, release);
  let east = 0.5 * driftAcceleration * powered ** 2;
  let height = 0.5 * liftAcceleration * powered ** 2;
  if (seconds > release) {
    const u = seconds - release;
    east += (driftAcceleration * release - Math.sin(releaseTilt) * separationSpeed) * u;
    height += (liftAcceleration * release + Math.cos(releaseTilt) * separationSpeed) * u - 0.5 * gravity * u ** 2;
  }
  return offsetFix(launchSite, east, 0, height);
}

function blendFix(p, q, across, vertical = across) {
  return location(p.lat + (q.lat - p.lat) * across,
    p.lon + (q.lon - p.lon) * across,
    p.h + (q.h - p.h) * vertical);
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
export function missionPosition(replayTime) {
  const t = Math.min(60, Math.max(0, replayTime));
  const seconds = flightSeconds(t), attached = t < 17;
  let booster = t <= 3 ? launchSite : localMotion(seconds, -0.65);
  let upper = attached ? booster : localMotion(seconds, 1.55);

  // Powered recovery and orbital insertion are exhibition transitions. No engine,
  // steering command or measured flight trajectory is inferred from these poses.
  if (t >= 47) booster = landingSite;
  else if (t > 26) {
    const across = smooth(t, 26, 44);
    const vertical = smooth(t, 38, 47);
    booster = blendFix(booster, landingSite, across, 1 - (1 - vertical) ** 2);
  }
  if (t >= 54) upper = circularCoast((t - 54) * 12);
  else if (t > 22) {
    const coastSeconds = -180 * Math.tanh((54 - t) * 12 / 180);
    upper = blendFix(upper, circularCoast(coastSeconds), smooth(t, 22, 54));
  }

  const stackTilt = releaseTilt * smooth(t, 6, 16);
  // Display attitude is independent of the ballistic centre. Let the booster
  // turn through half a revolution, then show the upright recovery attitude.
  const turn = Math.PI * smooth(t, 19, 26);
  const righting = smooth(t, 29, 37);
  const boosterAngle = (stackTilt + turn) * (1 - righting);
  const upperAngle = stackTilt - (Math.PI / 2 + releaseTilt) * smooth(t, 24, 52);
  const boosterPhase = t < 3 ? 'On launch stand' : attached ? 'Powered ascent'
    : t < 19 ? 'Coasting' : t < 26 ? 'Flipping'
    : t < 30 ? 'Boostback burn' : t < 40 ? 'Return coast' : t < 47 ? 'Landing burn' : 'Landed';
  const upperPhase = attached ? 'Attached' : t < 22 ? 'Coasting'
    : t < 54 ? 'Illustrated orbit insertion' : 'Two-body coast';
  return {
    upper, booster, attached, seconds, boosterPhase, upperPhase, boosterAngle, upperAngle,
    jointOffset: 13.6 * (1 - smooth(t, 27, 35)),
    boosterLight: smooth(t, 3, 3.4) * (1 - smooth(t, 16.5, 17))
      + 0.85 * smooth(t, 26, 26.15) * (1 - smooth(t, 29.85, 30))
      + 0.48 * smooth(t, 40, 40.2) * (1 - smooth(t, 46.8, 47)),
    upperLight: 0.7 * smooth(t, 22, 23) * (1 - smooth(t, 53, 54)),
    legs: smooth(t, 40, 45.5), fins: smooth(t, 21, 25), fairing: smooth(t, 25, 29),
  };
}
