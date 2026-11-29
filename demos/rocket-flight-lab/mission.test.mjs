import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundsFor, formatTime, missionSeconds, replayFrame } from './mission/mission-clock.js';
import { siteImagery, siteSurface } from './mission/site-surface.js';
import { Texture } from './vendor/three.module.min.js';
import {
  earthModel,
  toWorld,
  fromWorld,
  circularCoast,
  missionPosition,
  flightSeconds,
  offsetFix,
  launchSite,
  landingSite,
} from './mission/world-state.js';
const near = (x, y, tolerance) => assert.ok(Math.abs(x - y) <= tolerance, `${x} differs from ${y}`);
test('the recovery clock places visible events at the published PACE milestones', () => {
  for (const [frame, elapsed] of [[0, -3], [3, 0], [16.5, 139], [17, 143], [22, 150],
    [26, 156], [30, 196], [32, 255], [36, 346], [38, 371], [40, 418], [47, 452], [54, 620], [60, 692]]) {
    assert.equal(replayFrame(elapsed), frame);
    assert.equal(missionSeconds(frame), elapsed);
    assert.equal(missionPosition(frame).seconds, elapsed);
  }
  assert.equal(missionPosition(replayFrame(139)).boosterLight, 0);
  assert.equal(missionPosition(replayFrame(141)).attached, true);
  assert.equal(missionPosition(replayFrame(143)).attached, false);
  assert.equal(missionPosition(replayFrame(149.99)).upperLight, 0);
  assert.ok(missionPosition(replayFrame(150.5)).upperLight > 0);
  assert.equal(missionPosition(replayFrame(254.99)).fairing, 0);
  assert.ok(missionPosition(replayFrame(255.5)).fairing > 0);
  assert.equal(missionPosition(replayFrame(452)).boosterPhase, 'Landed');
  assert.equal(missionPosition(replayFrame(620)).upperLight, 0);
});

test('scrubbing and shared links round-trip on each clock, including countdown and endpoints', () => {
  for (const mode of ['illustrated', 'physics']) {
    const {start, end} = boundsFor(mode);
    assert.equal(replayFrame(start - 1, mode), 0);
    assert.equal(replayFrame(end + 1, mode), 60);
    let previous = -Infinity;
    for (let tick = 0; tick <= 1200; tick++) {
      const frame = tick / 20, elapsed = missionSeconds(frame, mode);
      assert.ok(elapsed > previous);
      near(replayFrame(elapsed, mode), frame, 1e-9);
      previous = elapsed;
    }
  }
  assert.equal(formatTime(-0.1), '−00:01');
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(452), '07:32');
  assert.equal(missionSeconds(17, 'physics'), flightSeconds(17));
});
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
test('the exhibit launches from historic LC-5 and its nearest imagery covers both pads', () => {
  // Pad 5, distinct from the shared Complex 5/6 blockhouse and the center of the site.
  const historicPad = toWorld(28.43944, -80.57333, 0);
  assert.ok(Math.hypot(...launchSite.point.map((value, i) => value - historicPad[i])) < 3);
  const close = siteImagery.at(-1);
  for (const pad of [launchSite, landingSite]) {
    const u = (pad.lon - close.west) / (close.east - close.west);
    const v = (pad.lat - close.south) / (close.north - close.south);
    assert.ok(Math.min(u, 1 - u, v, 1 - v) > 0.2, 'the pads must remain inside the opaque part of the close image');
  }
  const texture = new Texture();
  const mesh = siteSurface(texture, close, launchSite, siteImagery.length - 1);
  const { position, uv } = mesh.geometry.attributes;
  // The north and east edges of the north-up photograph must meet the corresponding
  // WGS 84 limits even though GPU coordinates are relative to the launch site.
  for (const i of [0, mesh.geometry.parameters.widthSegments, position.count - 1]) {
    const point = [position.getX(i), position.getY(i), position.getZ(i)]
      .map((offset, axis) => offset + launchSite.point[axis]);
    const fix = fromWorld(point);
    near(fix.lat, close.south + (close.north - close.south) * uv.getY(i), 1e-7);
    near(fix.lon, close.west + (close.east - close.west) * uv.getX(i), 1e-7);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
  texture.dispose();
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
test('the replay clears the tower vertically and tracks the tangent of a curving eastward ascent', () => {
  const metresPerDegree = 1 / (offsetFix(launchSite, 1, 0, 0).lon - launchSite.lon);
  const clearance = missionPosition(6);
  assert.ok(clearance.booster.h > 21);
  assert.equal(clearance.booster.lon, launchSite.lon);
  near(clearance.boosterAngle, 0, 1e-12);
  let previousLean = 0;
  for (const t of [8, 10, 12, 14, 16]) {
    const frame = missionPosition(t), before = missionPosition(t - 0.001).booster;
    const after = missionPosition(t + 0.001).booster;
    const east = (after.lon - before.lon) * metresPerDegree;
    const rise = after.h - before.h;
    const lean = Math.atan2(east, rise);
    assert.ok(east > 0 && rise > 0 && lean > previousLean);
    near(-frame.boosterAngle, lean, 1e-6);
    near(frame.upperAngle, frame.boosterAngle, 1e-12);
    previousLean = lean;
  }
  assert.ok(previousLean > Math.PI / 4);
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
    const eastSpeed = (begin, end) => {
      const delta = missionPosition(end)[stage].lon - missionPosition(begin)[stage].lon;
      return delta / (offsetFix(launchSite, 1, 0, 0).lon - launchSite.lon) / (flightSeconds(end) - flightSeconds(begin));
    };
    near(eastSpeed(17 - dt, 17), eastSpeed(17, 17 + dt), 2);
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
  assert.ok(landingSite.lon > launchSite.lon && landingSite.lat > launchSite.lat);
  const spacing = Math.hypot(...launchSite.point.map((v, i) => v - landingSite.point[i]));
  near(spacing, 190, 1);
  const landed = missionPosition(47);
  assert.equal(landed.legs, 1);
  assert.equal(landed.boosterLight, 0);
  assert.equal(landed.boosterAngle, 0);
  let previousHeight = Infinity;
  for (const t of [43, 44, 45, 46, 46.9, 46.99999]) {
    const frame = missionPosition(t);
    assert.equal(frame.booster.lon, landingSite.lon);
    assert.equal(frame.booster.lat, landingSite.lat);
    assert.equal(frame.boosterAngle, 0);
    assert.equal(frame.legs, 1);
    assert.ok(frame.booster.h > 0 && frame.booster.h < previousHeight);
    previousHeight = frame.booster.h;
  }
  assert.ok(missionPosition(45).booster.h > 2 && missionPosition(45).booster.h < 15);
  assert.ok(missionPosition(46.9).booster.h < 0.1);
  assert.ok(landed.upper.h > 0);
});

test('boostback, entry and landing appear as separate burns, with a descending, engine-first entry', () => {
  for (const t of [22, 25.9, 30, 34, 35.99, 38, 39.9, 47]) assert.equal(missionPosition(t).boosterLight, 0);
  for (const t of [26.25, 28, 29.8]) {
    assert.equal(missionPosition(t).boosterPhase, 'Boostback burn');
    assert.ok(missionPosition(t).boosterLight > 0);
  }
  assert.ok(missionPosition(26.5).booster.lon > missionPosition(26).booster.lon);
  assert.ok(missionPosition(29.9).booster.lon < missionPosition(29.5).booster.lon);
  const descentRate = t => {
    const before = missionPosition(t - 0.01), after = missionPosition(t + 0.01);
    return (before.booster.h - after.booster.h) / (after.seconds - before.seconds);
  };
  assert.ok(descentRate(36.2) > descentRate(37.8) && descentRate(37.8) > 0);
  for (const t of [36.2, 37, 37.8]) {
    const entry = missionPosition(t);
    assert.equal(entry.boosterPhase, 'Entry burn');
    assert.ok(entry.boosterLight > 0 && entry.upperLight > 0);
    assert.ok(Math.abs(entry.boosterAngle) < 0.1);
    assert.equal(entry.fins, 1);
    assert.equal(entry.legs, 0);
  }
  assert.equal(missionPosition(38).boosterPhase, 'Atmospheric descent');
  const landing = missionPosition(42);
  assert.equal(landing.boosterPhase, 'Landing burn');
  assert.ok(landing.boosterLight > 0);
});

test('illustrated poses are repeatable on seek and stay above ground', () => {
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
