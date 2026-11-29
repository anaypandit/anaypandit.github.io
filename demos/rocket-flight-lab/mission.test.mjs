import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  earthModel,
  toWorld,
  fromWorld,
  circularCoast,
  missionPosition,
  flightSeconds,
  launchSite,
  landingSite,
} from './mission/world-state.js';
const near = (x, y, tolerance) => assert.ok(Math.abs(x - y) <= tolerance, `${x} differs from ${y}`);
test('WGS 84 axes, poles, and geodetic round trips', () => {
  near(toWorld(0, 0, 0)[0], 6378137, 1e-7);
  near(toWorld(0, 90, 0)[2], -6378137, 1e-7);
  near(toWorld(90, 0, 0)[1], 6356752.314245, 1e-5);
  for (const [lat, lon, h] of [
    [-55.26, 179.89, 432100],
    [89.9, -46.3, 10],
    [12, -150, -3],
    [0, 0, 0],
  ]) {
    const got = fromWorld(toWorld(lat, lon, h));
    near(got.lat, lat, 1e-8);
    near(got.lon, lon, 1e-8);
    near(got.h, h, 1e-6);
  }
});
test('circular coast conserves radius and accounts for Earth rotation over one inertial orbit', () => {
  const origin = circularCoast(0),
    radius = Math.hypot(...origin.point),
    period = 2 * Math.PI * Math.sqrt(radius ** 3 / earthModel.mu);
  for (const t of [1, 72, 900, period]) near(Math.hypot(...circularCoast(t).point), radius, 1e-7);
  const end = circularCoast(period);
  near(end.lat, origin.lat, 1e-9);
  near(end.lon - origin.lon, (-earthModel.omega * period * 180) / Math.PI, 1e-8);
  const state = missionPosition(54).upper;
  near(state.lat, 29, 1e-9);
  near(state.lon, -59.55, 1e-9);
  near(state.h, 365000, 1e-6);
});
test('separation carries ascent velocity into free flight with a small opening gap', () => {
  const split = missionPosition(17);
  assert.deepEqual(split.upper, split.booster);
  assert.deepEqual(missionPosition(16.99).upper, missionPosition(16.99).booster);
  const gap = t => {
    const { upper, booster } = missionPosition(t);
    return Math.hypot(...upper.point.map((v, i) => v - booster.point[i]));
  };
  assert.ok(gap(17 + 1 / 60) < 0.05);
  assert.ok(gap(18) > 1 && gap(18) < 3);
  for (const stage of ['upper', 'booster']) {
    const dt = 0.01;
    const height = t => missionPosition(t)[stage].h;
    const before = (height(17) - height(17 - dt)) / dt;
    const after = (height(17 + dt) - height(17)) / dt;
    assert.ok(Math.abs(after - before) < 2, stage + ' release velocity');
    const mid = 19.5;
    near((height(mid - dt) - 2 * height(mid) + height(mid + dt)) / dt ** 2, -9.80665, 1e-5);
  }
  near(flightSeconds(20) - flightSeconds(17), 3, 1e-12);
  near(missionPosition(26).boosterAngle - split.boosterAngle, Math.PI, 1e-12);
});

test('the booster touches down on a separate hardstand, then stays at rest', () => {
  assert.deepEqual(missionPosition(0).booster, launchSite);
  assert.deepEqual(missionPosition(47).booster, landingSite);
  assert.deepEqual(missionPosition(60).booster, landingSite);
  assert.ok(landingSite.lon > launchSite.lon && landingSite.lat < launchSite.lat);
  const spacing = Math.hypot(...launchSite.point.map((v, i) => v - landingSite.point[i]));
  near(spacing, 190, 1);
  const landed = missionPosition(47);
  assert.equal(landed.legs, 1);
  assert.equal(landed.boosterLight, 0);
  assert.equal(landed.boosterAngle, 0);
  assert.ok(missionPosition(46.9).booster.h < 0.001);
  assert.ok(landed.upper.h > 0);
});

test('illustrated boostback and landing have two separate periods of engine light', () => {
  for (const t of [22, 25.9, 30, 34, 39.9, 47]) assert.equal(missionPosition(t).boosterLight, 0);
  for (const t of [26.25, 28, 29.8]) {
    assert.equal(missionPosition(t).boosterPhase, 'Boostback burn');
    assert.ok(missionPosition(t).boosterLight > 0);
  }
  const landing = missionPosition(42);
  assert.equal(landing.boosterPhase, 'Landing burn');
  assert.ok(landing.boosterLight > 0);
});

test('time-compressed playback is repeatable on seek and stays above ground', () => {
  const times = Array.from({ length: 1201 }, (_, i) => i / 20);
  const forward = times.map(t => missionPosition(t));
  for (let i = times.length - 1; i >= 0; i--) {
    const frame = missionPosition(times[i]);
    assert.deepEqual(frame, forward[i]);
    assert.ok(frame.upper.h >= 0 && frame.booster.h >= 0);
    if (i > 0) assert.ok(frame.seconds >= forward[i - 1].seconds);
  }
  const approach = missionPosition(46).booster;
  near(approach.lat, landingSite.lat, 1e-9);
  near(approach.lon, landingSite.lon, 1e-9);
  near(flightSeconds(60) - flightSeconds(54), 72, 1e-9);
});
