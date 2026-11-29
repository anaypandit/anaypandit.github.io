import { flightSeconds, launchSite, offsetFix } from './world-state.js';

// An unguided planar exhibit. All bodies use the same illustrative acceleration
// and linear damping. Coordinates are metres east and up in the launch frame.
const step = 1 / 8, gravity = 9.81, airSpeed = 28, airDrag = 0.0025;
const release = flightSeconds(17);
const boosterCenter = 6.8, centerSpacing = 9.4;
const relight = [95, 102], upperPulse = [104, 127], descentPulse = [210, 240];
const active = (s, [start, end]) => s >= start && s < end;
function boosterInput(s) {
  if (s < release) return 1;
  if (active(s, relight)) return 0.75;
  if (active(s, descentPulse)) return 0.5;
  return 0;
}
function upperInput(s) {
  return active(s, upperPulse) ? 0.75 : 0;
}
function body(height) {
  return { east: 0, height, vx: 0, vy: 0, angle: 0, spin: 0, grounded: false };
}
// A coarse side silhouette gives the first surface contact a finite footprint
// at any attitude. Each pair is axial distance from the body centre and radius.
const boosterHull = [[-6.23, 0.35], [-5.7, 0.71], [6.8, 0.75]];
const upperHull = [[-3.71, 0.39], [-2.6, 0.75], [2.4, 0.75], [4.8, 0]];
function floorHeight(hull, angle) {
  const c = Math.cos(angle), s = Math.abs(Math.sin(angle));
  return Math.max(...hull.map(([y, radius]) => -y * c + radius * s));
}
function advance(previous, power, dt, hull) {
  if (previous.grounded) return previous;
  const next = { ...previous };
  const midAngle = previous.angle + previous.spin * dt / 2;
  const acceleration = 2 * gravity * power;
  const ax = airDrag * (airSpeed - previous.vx) - acceleration * Math.sin(midAngle);
  const ay = -gravity - airDrag * previous.vy + acceleration * Math.cos(midAngle);
  next.vx += ax * dt;
  next.vy += ay * dt;
  next.east += (previous.vx + next.vx) * dt / 2;
  next.height += (previous.vy + next.vy) * dt / 2;
  next.spin = previous.spin * Math.exp(-0.1 * dt);
  next.angle += (previous.spin - next.spin) / 0.1;
  const clearance = next.height - floorHeight(hull, next.angle);
  if (clearance < 0) {
    const before = previous.height - floorHeight(hull, previous.angle);
    const fraction = Math.max(0, before / (before - clearance));
    next.east = previous.east + fraction * (next.east - previous.east);
    next.angle = previous.angle + fraction * (next.angle - previous.angle);
    next.height = floorHeight(hull, next.angle);
    next.vx = next.vy = next.spin = 0;
    next.grounded = true;
  }
  return next;
}
function integrate(pair, s, dt) {
  let [booster, upper] = pair;
  if (s < release) {
    booster = advance(booster, boosterInput(s), dt, boosterHull);
    return [booster, { ...booster, height: booster.height + centerSpacing }];
  }
  if (s === release) {
    // The latch opening gives the two bodies opposing separation impulses.
    booster = { ...booster, vy: booster.vy - 0.8, spin: 0.5 };
    upper = { ...upper, vy: upper.vy + 0.8, spin: -0.055 };
  }
  return [advance(booster, boosterInput(s), dt, boosterHull), advance(upper, upperInput(s), dt, upperHull)];
}
const frames = [[body(boosterCenter), body(boosterCenter + centerSpacing)]];
for (let i = 0; i < Math.ceil(flightSeconds(60) / step); i++) {
  frames.push(integrate(frames[i], i * step, step));
}
function fix(body) {
  return { ...offsetFix(launchSite, body.east, 0, body.height), grounded: body.grounded };
}
export function freeFlightPosition(replayTime) {
  const t = Math.min(60, Math.max(0, replayTime));
  const seconds = flightSeconds(t), attached = seconds < release;
  const index = Math.floor(seconds / step), remainder = seconds - index * step;
  const [booster, upper] = remainder ? integrate(frames[index], index * step, remainder) : frames[index];
  const boosterLight = t >= 3 && !booster.grounded ? boosterInput(seconds) : 0;
  const upperLight = upper.grounded ? 0 : upperInput(seconds);
  const boosterPhase = t < 3 ? 'On launch stand' : attached ? 'Powered ascent'
    : booster.grounded ? 'Surface contact' : active(seconds, relight) ? 'Boostback burn'
    : active(seconds, descentPulse) ? 'Descent pulse' : 'Unguided coast';
  const upperPhase = attached ? 'Attached' : upper.grounded ? 'Surface contact'
    : upperLight ? 'Upper-stage firing' : 'Unguided coast';
  return {
    seconds, attached, booster: fix(booster), upper: fix(upper),
    boosterAngle: booster.angle, upperAngle: upper.angle, boosterLight, upperLight, boosterPhase, upperPhase,
    legs: 0, fins: 0, fairing: 0,
  };
}

// Seek on or just after the event so the selected frame shows it.
function replayAtOrAfter(seconds) {
  let lo = 0, hi = 60;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (flightSeconds(mid) < seconds) lo = mid;
    else hi = mid;
  }
  const tick = Math.round(hi * 100);
  return Math.min(60, (tick + (flightSeconds(tick / 100) < seconds ? 1 : 0)) / 100);
}
function contactChapter(stage, name) {
  const firstRest = frames.findIndex(pair => pair[stage].grounded);
  if (firstRest < 0) return [];
  return [[replayAtOrAfter(firstRest * step), name + ' contact', name + ' reaches the surface',
    'Motion stops at the first contact between the stage silhouette and the model surface.']];
}
export const freeFlightChapters = [
  [0, 'On pad', 'On the launch stand', 'Both stages stand on the same centreline. A single engine sits beneath each stage.'],
  [3, 'Liftoff', 'Powered ascent', 'The booster lifts the joined stack. A steady crosswind slowly carries it east.'],
  [17, 'Separation', 'Stage separation', 'The latch releases. Both stages carry their ascent velocity into free flight.'],
  [19, 'Free rotation', 'The booster turns', 'An angular impulse at release starts the booster rotating. Passive damping slows the turn.'],
  [replayAtOrAfter(relight[0]), 'Boostback', 'Boostback burn', 'One fixed engine pulse during the turn reverses the booster’s eastward drift. The resulting coast carries it west.'],
  [replayAtOrAfter(upperPulse[0]), 'Upper-stage firing', 'Upper-stage engine fires', 'The upper engine adds a pulse along its own axis, then shuts down for the coast.'],
  [replayAtOrAfter(descentPulse[0]), 'Descent pulse', 'The booster fires during descent', 'The booster fires again as it falls. The stage attitude determines which way the force acts.'],
  ...contactChapter(0, 'Booster'), ...contactChapter(1, 'Upper stage'),
].sort((a, b) => a[0] - b[0]);
