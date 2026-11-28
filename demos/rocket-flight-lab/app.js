'use strict';
const $ = (id) => document.getElementById(id);
const fmt = (x, n = 1) =>
  (Math.abs(x) < 0.5 * 10 ** -n ? 0 : x).toLocaleString('en-US', {
    minimumFractionDigits: n,
    maximumFractionDigits: n,
  });
function timecode(t) {
  const whole = Math.round(t * 100),
    pad = (n) => String(n).padStart(2, '0');
  return (
    pad(Math.floor(whole / 6000)) + ':' + pad(Math.floor(whole / 100) % 60) + '.' + pad(whole % 100)
  );
}
const inputKeys = ['dry', 'prop', 'burn', 'thrust', 'area', 'cd'];
const charts = createFlightCharts($('chart'), seek);
const inspector = createVehicleInspector($('inspector'));
let current,
  pinned = null,
  elapsed = 0,
  playing = false,
  frame = 0,
  anchorTime = 0,
  anchorClock = 0,
  inspecting = false;
let eventButtons = [],
  activeEvent = -1,
  previousPhase = '',
  previousButton = '';
const duration = () => current.rows.at(-1).t;
function setPlayButtons() {
  const state = playing ? 'pause' : elapsed >= duration() ? 'replay' : 'play';
  if (state === previousButton) return;
  previousButton = state;
  const name = state === 'pause' ? 'Pause flight' : state === 'replay' ? 'Replay flight' : 'Play flight';
  const glyph = icon(state === 'replay' ? 'reset' : state);
  $('play').innerHTML = glyph + '<span>' + name + '</span>';
  $('transportPlay').innerHTML = glyph;
  $('transportPlay').setAttribute('aria-label', name);
}
function stop() {
  playing = false;
  cancelAnimationFrame(frame);
  setPlayButtons();
}
function togglePlay() {
  if (playing) {
    stop();
    return;
  }
  if (elapsed >= duration()) drawTime(0);
  playing = true;
  anchorTime = elapsed;
  anchorClock = performance.now();
  setPlayButtons();
  function tick(now) {
    if (!playing) return;
    drawTime(anchorTime + ((now - anchorClock) / 1000) * Number($('rate').value));
    if (elapsed >= duration()) stop();
    else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
function sampleAt(t) {
  const rows = current.rows;
  // Steps that land exactly on burnout or ground crossing can be shorter than dt.
  let low = 0,
    high = rows.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (rows[mid].t < t) low = mid + 1;
    else high = mid;
  }
  if (!low || rows[low].t === t) return rows[low];
  const before = rows[low - 1],
    after = rows[low],
    mix = (t - before.t) / (after.t - before.t);
  const row = { t };
  for (const field of ['h', 'v', 'm', 'a'])
    row[field] = before[field] + (after[field] - before[field]) * mix;
  // Acceleration changes discontinuously at cutoff.
  if (before.t < current.p.burn && after.t >= current.p.burn - 1e-9) row.a = before.a;
  return row;
}
function flightPhase(r) {
  if (r.t >= duration()) {
    if (!current.flying) return 'No liftoff';
    if (current.landed) return 'Ground crossing';
    return 'Time limit';
  }
  if (r.h <= 0 && r.v <= 0) return 'On pad';
  if (r.t < current.p.burn - 1e-8) return 'Powered ascent';
  if (!current.truncated && Math.abs(r.t - current.apogee.t) < 0.012) return 'Apogee';
  return r.v >= 0 ? 'Coasting' : 'Descending';
}
function drawTime(value) {
  elapsed = Math.max(0, Math.min(duration(), value));
  const row = sampleAt(elapsed),
    phase = flightPhase(row);
  $('clock').textContent = 'T+ ' + timecode(elapsed);
  $('scrub').value = elapsed;
  $('scrub').style.setProperty('--played', (elapsed / duration()) * 100 + '%');
  $('scrub').setAttribute('aria-valuetext', fmt(elapsed, 2) + ' seconds, ' + phase);
  $('altitude').textContent = fmt(row.h);
  $('velocity').textContent = fmt(row.v);
  $('mass').textContent = fmt(row.m, 2);
  $('accel').textContent = fmt(row.a);
  const fuel = Math.round(100 * Math.max(0, Math.min(1, (row.m - current.p.dry) / current.p.prop)));
  $('fuelValue').textContent = fuel + '%';
  $('fuelMeter').value = fuel;
  if (phase !== previousPhase) {
    $('phase').textContent = phase;
    previousPhase = phase;
  }
  const elevation = Math.max(0, row.h),
    lift = 1 - Math.exp(-elevation / 8);
  const distance = Math.min(1, Math.log1p(elevation) / Math.log1p(Math.max(current.apogee.h, 1)));
  if (!inspecting) {
    const camera = lift * (0.22 + 0.59 * distance);
    $('terrain').style.transform = 'translateY(' + camera * 100 + '%)';
    $('rocket').style.transform =
      'translate(-50%,' +
      -lift * (15 + 11 * distance) +
      '%) scale(' +
      (1 - lift * (0.25 + 0.28 * distance)) +
      ')';
    $('shadow').style.opacity = String(1 - lift);
    $('stand').style.transform = 'translate(-50%,' + (camera * 100) / 0.35 + '%)';
    const isPowered = phase === 'Powered ascent';
    $('plume').hidden = !isPowered;
    if (isPowered) $('plume').style.transform = 'scaleY(' + (0.9 + 0.12 * Math.sin(elapsed * 43)) + ')';
  }
  charts.setCursor(row);
  let index = eventButtons.length - 1;
  while (index > 0 && eventButtons[index].time > elapsed + 1e-7) index--;
  if (index !== activeEvent) {
    activeEvent = index;
    eventButtons.forEach(({ button }, i) => {
      button.classList.toggle('reached', i <= index);
      if (i === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }
  setPlayButtons();
}
function seek(value) {
  stop();
  drawTime(value);
}
function buildEvents() {
  const last = current.rows.at(-1),
    cutoff = current.burnout,
    top = current.apogee;
  const events = [{ name: 'On pad', detail: 'Initial state', time: 0 }];
  if (cutoff)
    events.push({ name: 'Engine cutoff', detail: fmt(cutoff.h) + ' m altitude', time: cutoff.t });
  if (current.flying && top.t > 0 && (!current.truncated || top.t < last.t))
    events.push({ name: 'Apogee', detail: fmt(top.h) + ' m altitude', time: top.t });
  if (current.landed) events.push({ name: 'Ground crossing', detail: 'End of flight', time: last.t });
  if (current.truncated)
    events.push({ name: 'Time limit', detail: 'End of recorded samples', time: last.t });
  events.sort((a, b) => a.time - b.time);
  $('eventList').replaceChildren();
  eventButtons = events.map((event) => {
    const li = document.createElement('li'),
      button = document.createElement('button');
    button.type = 'button';
    button.innerHTML =
      '<span class="event-dot" aria-hidden="true"></span><span><span class="event-name">' +
      event.name +
      '</span><span class="event-detail">' +
      event.detail +
      '</span></span><span class="event-time">T+ ' +
      fmt(event.time, 2) +
      ' s</span>';
    button.setAttribute(
      'aria-label',
      'Seek to ' + event.name + ' at ' + fmt(event.time, 2) + ' seconds',
    );
    button.addEventListener('click', () => seek(event.time));
    li.append(button);
    $('eventList').append(li);
    return { time: event.time, button };
  });
  activeEvent = -1;
}
function updateComparison() {
  $('pinnedLegend').hidden = !pinned;
  $('clear').hidden = !pinned;
  $('pin').querySelector('span').textContent = pinned ? 'Replace pin' : 'Pin run';
  const delta = pinned ? current.apogee.h - pinned.apogee.h : 0;
  const peakLabel = current.truncated || pinned?.truncated ? 'Recorded peak altitude' : 'Apogee';
  $('comparison').textContent = pinned
    ? peakLabel +
      ' difference ' +
      (delta >= 0 ? '+' : '') +
      fmt(delta) +
      ' m · pinned peak ' +
      fmt(pinned.apogee.h) +
      ' m.'
    : 'Pin this run to compare it with your next configuration.';
  charts.setRun(current, pinned);
}
function installRun(run) {
  current = run;
  stop();
  elapsed = 0;
  $('scrub').max = duration();
  $('peakLabel').textContent = run.truncated ? 'Peak recorded' : 'Apogee';
  $('apogee').textContent = fmt(run.apogee.h);
  $('speed').textContent = fmt(run.maxSpeed);
  $('duration').textContent = fmt(duration());
  $('twr').textContent = fmt(run.twr, 2);
  $('status').textContent = !run.flying
    ? 'The vehicle stayed on the pad throughout the burn.'
    : run.truncated
      ? 'Recording ended at the simulation time limit.'
      : 'Ground crossing assumes free descent without a recovery system.';
  buildEvents();
  updateComparison();
  drawTime(0);
}
function setView(inspect) {
  inspecting = inspect;
  $('rangeMode').setAttribute('aria-pressed', String(!inspect));
  $('inspectMode').setAttribute('aria-pressed', String(inspect));
  $('rangeView').hidden = inspect;
  $('inspectView').hidden = !inspect;
  $('cameraName').textContent = inspect ? 'CAM 02 / DRAG TO ORBIT' : 'CAM 01 / RANGE';
  inspector.setActive(inspect);
  drawTime(elapsed);
}
$('rangeMode').onclick = () => setView(false);
$('inspectMode').onclick = () => setView(true);
$('zoomIn').onclick = () => inspector.changeZoom(0.12);
$('zoomOut').onclick = () => inspector.changeZoom(-0.12);
$('resetCamera').onclick = () => inspector.reset();
$('play').onclick = togglePlay;
$('transportPlay').onclick = togglePlay;
$('scrub').addEventListener('input', () => seek(Number($('scrub').value)));
$('scrub').addEventListener('keydown', (e) => {
  const step = e.shiftKey ? 1 : 0.1,
    targets = {
      ArrowLeft: elapsed - step,
      ArrowDown: elapsed - step,
      ArrowRight: elapsed + step,
      ArrowUp: elapsed + step,
      Home: 0,
      End: duration(),
    };
  if (e.key in targets) {
    e.preventDefault();
    seek(targets[e.key]);
  }
});
$('rate').onchange = () => {
  anchorTime = elapsed;
  anchorClock = performance.now();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) stop();
});
for (const [id, key] of [
  ['altPlot', 'h'],
  ['velPlot', 'v'],
]) {
  $(id).onclick = () => {
    charts.setQuantity(key);
    $('altPlot').setAttribute('aria-pressed', String(key === 'h'));
    $('velPlot').setAttribute('aria-pressed', String(key === 'v'));
  };
}
$('pin').onclick = () => {
  pinned = current;
  updateComparison();
};
$('clear').onclick = () => {
  pinned = null;
  updateComparison();
};
$('configure').onclick = () => {
  stop();
  inputKeys.forEach((k) => {
    $(k).value = current.p[k];
  });
  $('drag').checked = current.p.drag;
  $('error').textContent = '';
  $('settings').showModal();
};
$('closeSettings').onclick = () => $('settings').close();
$('settings').addEventListener('click', (e) => {
  if (e.target !== $('settings')) return;
  const b = $('settings').getBoundingClientRect();
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
    $('settings').close();
});
$('reset').onclick = () => {
  for (const k of inputKeys) $(k).value = RocketPhysics.defaults[k];
  $('drag').checked = RocketPhysics.defaults.drag;
  $('error').textContent = '';
};
$('config').addEventListener('submit', (e) => {
  e.preventDefault();
  try {
    const config = { drag: $('drag').checked };
    inputKeys.forEach((k) => {
      config[k] = $(k).valueAsNumber;
    });
    const run = RocketPhysics.simulate(config);
    if (!run.rows.every((r) => ['t', 'h', 'v', 'm', 'a', 'q'].every((key) => Number.isFinite(r[key]))))
      throw Error('This configuration exceeds the numerical range of the model.');
    installRun(run);
    $('settings').close();
  } catch (err) {
    $('error').textContent = err.message;
  }
});
$('csv').onclick = () => {
  const fields = ['t', 'h', 'v', 'm', 'a', 'q', 'phase'];
  const lines = [
    'time_s,altitude_m,vertical_velocity_m_s,mass_kg,net_acceleration_m_s2,dynamic_pressure_Pa,phase',
    ...current.rows.map((r) =>
      fields.map((k) => (typeof r[k] === 'number' ? r[k].toFixed(6) : r[k])).join(','),
    ),
  ];
  const link = document.createElement('a'),
    url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  link.href = url;
  link.download = 'rocket-flight.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const checks = RocketPhysics.checks();
$('checkCount').textContent = checks.filter((c) => c.pass).length + '/' + checks.length + ' passed';
$('checks').innerHTML = checks
  .map(
    (c) =>
      '<li><span>' +
      c.name +
      '<small>Error ' +
      c.error.toExponential(2) +
      ' ' +
      c.unit +
      ' · tolerance ' +
      c.tolerance +
      ' ' +
      c.unit +
      '</small></span><strong class="' +
      (c.pass ? 'pass' : '') +
      '">' +
      (c.pass ? 'Pass' : 'Fail') +
      '</strong></li>',
  )
  .join('');
installRun(RocketPhysics.simulate());
