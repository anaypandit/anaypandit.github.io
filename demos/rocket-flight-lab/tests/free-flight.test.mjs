import assert from 'node:assert/strict';
import test from 'node:test';
import { freeFlightChapters, freeFlightEnd, freeFlightPosition as state } from '../mission/free-flight.js';
import { flightSeconds, launchSite, offsetFix } from '../mission/world-state.js';
import { replayFrame } from '../mission/mission-clock.js';

function near(value, expected, tolerance) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} differs from ${expected}`);
}
function verticalSpeed(stage, t, dt) {
  return (state(t + dt)[stage].h - state(t)[stage].h) / (flightSeconds(t + dt) - flightSeconds(t));
}
test('stack starts on the stand and maintains its stage spacing through release', () => {
  for (const t of [0, 2.5, 3]) {
    const { booster, upper } = state(t);
    assert.equal(booster.lon, launchSite.lon);
    assert.equal(booster.lat, launchSite.lat);
    assert.equal(booster.h, 6.8);
    near(upper.h, 16.2, 1e-12);
  }
  for (const t of [0, 9.82, 16.999, 17]) {
    const { booster, upper, attached, upperPhase, upperLight } = state(t);
    assert.equal(attached, t < 17);
    if (attached) {
      assert.equal(upperPhase, 'Attached');
      assert.equal(upperLight, 0);
    }
    assert.equal(booster.lon, upper.lon);
    near(upper.h - booster.h, 9.4, 1e-9);
  }
  const before = verticalSpeed('booster', 16.999, 0.001);
  near(verticalSpeed('booster', 17, 0.001), before - 0.8, 0.04);
  near(verticalSpeed('upper', 17, 0.001), before + 0.8, 0.04);
  assert.ok(state(17.1).upper.h - state(17.1).booster.h > 9.4);
});

test('angular impulse starts a free turn and subsequent angular speed decays', () => {
  const release = state(17), first = state(18), second = state(19);
  assert.equal(release.boosterAngle, 0);
  assert.equal(release.upperAngle, 0);
  assert.ok(first.boosterAngle > 0 && first.upperAngle < 0);
  assert.ok(second.boosterAngle - first.boosterAngle < first.boosterAngle);
  assert.ok(Math.abs(state(28).boosterAngle) > Math.PI);
});

test('unpowered stages follow the closed-form wind and gravity coast at arbitrary seek times', () => {
  const decayRate = 0.0025, start = 132, sampleRadius = 0.02;
  const degreesPerKilometre = offsetFix(launchSite, 1000, 0, 0).lon - launchSite.lon;
  const sample = (stage, seconds) => {
    const fix = state(replayFrame(seconds, 'physics'))[stage];
    return { east: (fix.lon - launchSite.lon) * 1000 / degreesPerKilometre, up: fix.h };
  };
  for (const stage of ['booster', 'upper']) {
    // Both engines are off throughout this interval. Measure starting velocity
    // from the displayed positions so the test does not depend on powered flight.
    const origin = sample(stage, start);
    const before = sample(stage, start - sampleRadius), after = sample(stage, start + sampleRadius);
    for (const seconds of [199.19, 152.03, 176.875, 132.001]) {
      const actual = sample(stage, seconds);
      const left = sample(stage, seconds - sampleRadius), right = sample(stage, seconds + sampleRadius);
      const elapsed = seconds - start, retained = Math.exp(-decayRate * elapsed);
      for (const [axis, terminal] of [['east', 28], ['up', -9.81 / decayRate]]) {
        const initial = (after[axis] - before[axis]) / (2 * sampleRadius);
        const expectedVelocity = terminal + (initial - terminal) * retained;
        const expectedOffset = terminal * elapsed + (initial - terminal) * (1 - retained) / decayRate;
        near(actual[axis] - origin[axis], expectedOffset, 0.001);
        near((right[axis] - left[axis]) / (2 * sampleRadius), expectedVelocity, 0.00002);
      }
    }
  }
});

test('each firing chapter illuminates the active stage and bends its path', () => {
  for (const [t, boosterOn, upperOn] of [
    [2, false, false], [5, true, false], [19, false, false],
    [22, true, false], [26.7, false, false], [27, false, true],
    [30, false, false], [35, true, false], [38, false, false], [42, false, false],
  ]) {
    const s = state(t);
    assert.equal(s.boosterLight > 0, boosterOn);
    assert.equal(s.upperLight > 0, upperOn);
  }
  const coast = state(21), ignition = state(22), firing = state(23);
  assert.ok(ignition.booster.lon > coast.booster.lon);
  assert.ok(state(23.01).booster.lon < firing.booster.lon);
  assert.ok(state(26.01).booster.lon < state(26).booster.lon);
  assert.ok(verticalSpeed('booster', 35, 0.01) < 0);
  for (const [name, key, seconds] of [
    ['Booster relight', 'boosterLight', 95], ['Upper-stage firing', 'upperLight', 104],
    ['Descent pulse', 'boosterLight', 210],
  ]) {
    const [start] = freeFlightChapters.find(chapter => chapter[1] === name);
    near(flightSeconds(start), seconds, 1e-8);
    assert.ok(state(start)[key] > 0);
    assert.equal(state(start - 0.01)[key], 0);
  }
});

test('each surface contact occurs on its computed track and holds the contact pose', () => {
  for (const [stage, name] of [['booster', 'Booster impact'], ['upper', 'Upper stage impact']]) {
    const [t] = freeFlightChapters.find(chapter => chapter[1] === name);
    const seconds = flightSeconds(t);
    const impact = state(t), end = state(60);
    assert.equal(replayFrame(Number(seconds.toFixed(8)), 'physics'), t);
    assert.equal(state(replayFrame(seconds - 0.000001, 'physics'))[stage].grounded, false);
    assert.deepEqual(state(replayFrame(seconds + 0.000001, 'physics'))[stage], end[stage]);
    assert.equal(impact[stage].grounded, true);
    assert.equal(impact[stage + 'Phase'], 'Impact');
    assert.deepEqual(impact[stage], end[stage]);
    assert.equal(impact[stage + 'Angle'], end[stage + 'Angle']);
    assert.equal(end[stage + 'Light'], 0);
    assert.ok(impact[stage].h > 0 && impact[stage].h < 7.5);
  }
  assert.notEqual(state(60).upper.lon, state(60).booster.lon);
});

test('the unguided experiment ends at the second impact, including on older postflight links', () => {
  const finalCue = freeFlightChapters.at(-1)[0];
  assert.equal(freeFlightEnd.frame, finalCue);
  assert.equal(freeFlightEnd.elapsed, flightSeconds(finalCue));
  const justBefore = state(replayFrame(freeFlightEnd.elapsed - 0.000001, 'physics'));
  assert.equal(justBefore.booster.grounded, true);
  assert.equal(justBefore.upper.grounded, false);
  const final = state(finalCue);
  assert.equal(final.boosterPhase, 'Impact');
  assert.equal(final.upperPhase, 'Impact');
  assert.equal(final.seconds, freeFlightEnd.elapsed);
  for (const oldCue of [finalCue + 0.001, 59, 60, 65]) assert.deepEqual(state(oldCue), final);
});

test('samples are finite above the surface and independent of seek order and playback rate', () => {
  const times = Array.from({ length: 601 }, (_, i) => i / 10);
  const forwards = times.map(t => state(t));
  for (let i = times.length - 1; i >= 0; i--) {
    const seen = state(times[i]);
    assert.deepEqual(seen, forwards[i]);
    for (const fix of [seen.booster, seen.upper]) {
      assert.ok(fix.h >= 0);
      assert.ok(fix.point.every(Number.isFinite));
    }
  }
  assert.deepEqual(state(-10), state(0));
  assert.deepEqual(state(99), state(60));
});
