import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  earthModel,
  toWorld,
  fromWorld,
  circularCoast,
  missionPosition,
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
test('stages fly east over the Atlantic and the booster lands beside the launch tower', () => {
  const pad = missionPosition(0).booster;
  assert.deepEqual([pad.lat, pad.lon, pad.h], [28.46, -80.55, 0]);
  assert.deepEqual(missionPosition(12).upper, missionPosition(12).booster);
  assert.deepEqual(missionPosition(17).upper, missionPosition(17).booster);
  for (const t of [11, 17, 26, 37, 47, 54, 60])
    assert.ok(missionPosition(t).upper.lon > missionPosition(t - 1).upper.lon);
  assert.ok(missionPosition(24).booster.lon > missionPosition(17).booster.lon);
  assert.ok(missionPosition(41).booster.lon < missionPosition(35).booster.lon);
  assert.ok(missionPosition(47).upper.h > 0);
  assert.deepEqual(pad, launchSite);
  assert.deepEqual(missionPosition(47).booster, landingSite);
  const separation = Math.hypot(...pad.point.map((v, i) => v - landingSite.point[i]));
  near(separation, 132, 1);
  assert.deepEqual(missionPosition(60).booster, missionPosition(47).booster);
});
