import { parseRecording, parseRecordingAsync, savedRecording } from './recording.js';
const $ = (id) => document.getElementById(id);
const formatters = new Map();
function fmt(x, n = 2) {
  if (!formatters.has(n))
    formatters.set(
      n,
      new Intl.NumberFormat('en-US', { minimumFractionDigits: n, maximumFractionDigits: n }),
    );
  return formatters.get(n).format(x);
}
const charts = createFlightCharts($('chart'), seek);
let run,
  source,
  playing = false,
  elapsed = 0,
  frame = 0,
  prev = 0,
  index = -1,
  revision = 0;
let track = null,
  trackVersion = 0;
async function installTrack(record) {
  const version = ++trackVersion;
  track?.dispose();
  track = null;
  $('trackPanel').hidden = !record.georeferenced;
  if (!record.georeferenced) return;
  $('trackReadout').textContent = 'Loading Earth view…';
  try {
    const [{ createGlobe }, { geoTrack }] = await Promise.all([
      import('./globe.js'),
      import('./world-state.js'),
    ]);
    if (version !== trackVersion) return;
    const old = $('trackCanvas'),
      canvas = old.cloneNode(false);
    old.replaceWith(canvas);
    const camera = await createGlobe(canvas, renderTrack, {
      sample: geoTrack(record.rows),
      duration: record.rows.at(-1).t,
    });
    if (version !== trackVersion) {
      camera.dispose();
      return;
    }
    track = camera;
    renderTrack();
  } catch {
    if (version === trackVersion)
      $('trackReadout').textContent =
        '3D graphics are unavailable. The recorded channels remain available above.';
  }
}
function renderTrack() {
  if (!track) return;
  const chase = $('trackMode').value,
    p = track.render(elapsed, true, chase).position;
  $('trackReadout').textContent =
    p.lat.toFixed(5) +
    '°, ' +
    p.lon.toFixed(5) +
    '° · ellipsoid height ' +
    fmt(p.h) +
    ' m · ' +
    (chase === 'globe' ? 'symbol enlarged' : '1:1 vehicle');
}
$('trackMode').onchange = renderTrack;
new ResizeObserver(renderTrack).observe($('trackPanel'));
function example() {
  const r = RocketPhysics.simulate(),
    columns = ['t', 'h', 'v', 'm', 'a', 'q', 'phase'];
  return {
    name: 'vertical-lab-example.csv',
    example: true,
    text: [
      'time_s,altitude_m,vertical_velocity_m_s,mass_kg,net_acceleration_m_s2,dynamic_pressure_Pa,phase',
      ...r.rows.map((row) =>
        columns.map((k) => (typeof row[k] === 'number' ? row[k].toFixed(6) : row[k])).join(','),
      ),
    ].join('\n'),
  };
}
function stop() {
  playing = false;
  cancelAnimationFrame(frame);
  $('dataPlay').setAttribute('aria-label', 'Play recording');
  $('dataPlay').innerHTML = icon('play');
}
function draw(t) {
  const rows = run.rows;
  elapsed = Math.max(0, Math.min(t, rows.at(-1).t));
  $('recordTime').value = elapsed;
  $('recordTime').style.setProperty('--played', 100 * (elapsed / rows.at(-1).t) + '%');
  let l = 0,
    h = rows.length - 1;
  while (l < h) {
    const m = (l + h) >> 1;
    if (rows[m].t < elapsed) l = m + 1;
    else h = m;
  }
  const i = l > 0 && elapsed - rows[l - 1].t < rows[l].t - elapsed ? l - 1 : l;
  const duration = rows.at(-1).t;
  const scale = duration < 0.001 ? 1e6 : duration < 1 ? 1000 : 1;
  const unit = scale === 1e6 ? 'µs' : scale === 1000 ? 'ms' : 's';
  const sourceDigits = Math.min(12, Math.max(3, Math.ceil(-Math.log10(run.minimumInterval) - 1e-8)));
  const clockDigits = Math.max(2, sourceDigits - Math.log10(scale));
  $('dataClock').textContent = fmt(elapsed * scale, clockDigits) + ' ' + unit;
  $('recordTime').setAttribute('aria-valuetext', fmt(elapsed, sourceDigits) + ' seconds');
  renderTrack();
  if (i === index) return;
  index = i;
  const row = rows[i];
  charts.setCursor(row);
  $('sampleNumber').textContent = 'Sample ' + (i + 1).toLocaleString();
  $('readouts').replaceChildren();
  for (const [key, name, unit] of [
    ['h', 'Altitude', 'm'],
    ['v', 'Vertical velocity', 'm/s'],
    ['m', 'Mass', 'kg'],
    ['a', 'Net acceleration', 'm/s²'],
    ['q', 'Dynamic pressure', 'Pa'],
    ['phase', 'Recorded phase', ''],
  ]) {
    if (row[key] === undefined) continue;
    const wrapper = document.createElement('div'),
      dt = document.createElement('dt'),
      dd = document.createElement('dd'),
      small = document.createElement('small');
    dt.textContent = name;
    dd.textContent = key === 'phase' ? row[key] : fmt(row[key]);
    small.textContent = ' ' + unit;
    dd.append(small);
    wrapper.append(dt, dd);
    $('readouts').append(wrapper);
  }
  $('rows').replaceChildren();
  const first = Math.max(0, Math.min(i - 2, rows.length - 5));
  for (let j = first; j < Math.min(rows.length, first + 5); j++) {
    const tr = document.createElement('tr');
    if (j === i) tr.setAttribute('aria-current', 'true');
    for (const k of ['sourceTime', 'h', 'v']) {
      const td = document.createElement('td');
      // A recording can start at a fractional timestamp even with widely spaced samples.
      td.textContent = k === 'sourceTime' ? String(rows[j].sourceTime) : fmt(rows[j][k]);
      tr.append(td);
    }
    $('rows').append(tr);
  }
}
function seek(t) {
  stop();
  draw(t);
}
function install(file, parsed = parseRecording(file.text)) {
  stop();
  source = file;
  run = parsed;
  index = -1;
  $('recordTime').max = run.rows.at(-1).t;
  $('fileInfo').textContent = file.example
    ? 'Simulated example · Vertical flight lab'
    : file.name + ' · Local recording';
  $('sample').hidden = Boolean(file.example);
  $('count').textContent = run.rows.length.toLocaleString() + ' samples';
  charts.setRun(run, null);
  installTrack(run);
  draw(0);
}
$('dataPlay').onclick = () => {
  if (playing) {
    stop();
    return;
  }
  if (elapsed >= run.rows.at(-1).t) draw(0);
  playing = true;
  prev = performance.now();
  $('dataPlay').innerHTML = icon('pause');
  $('dataPlay').setAttribute('aria-label', 'Pause recording');
  function tick(now) {
    draw(elapsed + ((now - prev) / 1000) * Number($('dataRate').value));
    prev = now;
    if (elapsed >= run.rows.at(-1).t) stop();
    else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
};
$('recordTime').oninput = (e) => seek(+e.target.value);
$('recordTime').onkeydown = (e) => {
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    seek(e.key === 'Home' ? 0 : run.rows.at(-1).t);
    return;
  }
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  seek(
    run.rows[Math.max(0, Math.min(run.rows.length - 1, index + (e.key === 'ArrowRight' ? 1 : -1)))].t,
  );
};
$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const version = ++revision;
  try {
    if (file.size > 8 * 1024 * 1024) throw Error('Choose a CSV of 8 MiB or less.');
    $('dataMessage').textContent = 'Opening recording…';
    const bytes = await file.arrayBuffer();
    if (version !== revision) return;
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      throw Error('Choose a UTF-8 encoded CSV.');
    }
    const data = { name: file.name, text };
    const parsed = await parseRecordingAsync(text, () => version === revision);
    if (!parsed || version !== revision) return;
    install(data, parsed);
    $('dataMessage').textContent = '';
    try {
      await savedRecording('put', data);
    } catch {
      if (version === revision)
        $('dataMessage').textContent = 'Opened for this session. Browser storage is unavailable.';
    }
  } catch (err) {
    if (version === revision) $('dataMessage').textContent = err.message;
  }
};
$('sample').onclick = async () => {
  const version = ++revision;
  install(example());
  $('dataMessage').textContent = '';
  try {
    await savedRecording('delete');
  } catch {
    if (version === revision)
      $('dataMessage').textContent =
        'The example is open. The browser could not clear its stored recording.';
  }
};
$('download').onclick = () => {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([source.text], { type: 'text/csv;charset=utf-8' }));
  a.href = url;
  a.download = source.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
for (const [id, key] of [
  ['altPlot', 'h'],
  ['velPlot', 'v'],
])
  $(id).onclick = () => {
    charts.setQuantity(key);
    $('altPlot').setAttribute('aria-pressed', String(key === 'h'));
    $('velPlot').setAttribute('aria-pressed', String(key === 'v'));
  };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
install(example());
try {
  const stored = await savedRecording('get');
  if (stored && revision === 0) {
    const parsed = await parseRecordingAsync(stored.text, () => revision === 0);
    if (parsed && revision === 0) install(stored, parsed);
  }
} catch {}
