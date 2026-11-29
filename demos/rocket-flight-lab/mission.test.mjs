import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  earthModel,
  toWorld,
  fromWorld,
  circularCoast,
  missionPosition,
  geoTrack,
} from './mission/world-state.js';
import { parseRecording } from './mission/recording.js';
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
  near(state.lat, 28, 1e-9);
  near(state.lon, 92, 1e-9);
  near(state.h, 365000, 1e-6);
});
test('stages separate over the illustrated Gujarat range and the booster returns to the same pad', () => {
  const pad = missionPosition(0).booster;
  assert.deepEqual([pad.lat, pad.lon, pad.h], [22, 71, 0]);
  assert.deepEqual(missionPosition(12).upper, missionPosition(12).booster);
  assert.deepEqual(missionPosition(17).upper, missionPosition(17).booster);
  assert.ok(missionPosition(47).upper.h > 0);
  assert.deepEqual(missionPosition(47).booster, pad);
  assert.deepEqual(missionPosition(60).booster, missionPosition(47).booster);
});
test('recording import preserves source time, optional channels, and quoted labels', () => {
  const r = parseRecording(
    '\uFEFFtime_s,altitude_m,vertical_velocity_m_s,phase\r\n10,2,1,"One, two"\r\n11,3,1,"Say ""hello"""\r\n',
  );
  assert.equal(r.rows[0].sourceTime, 10);
  assert.equal(r.rows[0].t, 0);
  assert.equal(r.rows[1].phase, 'Say "hello"');
  assert.equal(r.rows[0].phase, 'One, two');
  assert.throws(() => parseRecording('time_s,altitude_m,vertical_velocity_m_s\n0,3,2\n0,4,2'));
  assert.throws(() => parseRecording('time_s,altitude_m,vertical_velocity_m_s\n0,NaN,2\n1,4,2'));
});
test('measured geographic tracks preserve ellipsoid heights and cross the date line locally', () => {
  const head = 'time_s,altitude_m,vertical_velocity_m_s,latitude_deg,longitude_deg,ellipsoid_height_m';
  const data = parseRecording(head + '\n5,0,1,15,179,80\n7,2,1,15,-179,82');
  assert.ok(data.georeferenced);
  const p = geoTrack(data.rows)(1).upper;
  near(Math.abs(p.lon), 180, 1e-9);
  near(p.h, 81, 1e-7);
  assert.throws(() => parseRecording(head + '\n0,0,1,91,5,0\n1,1,1,91,5,1'));
});
