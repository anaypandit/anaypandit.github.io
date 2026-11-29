import { createGlobe } from './globe.js';
import { createVehicleCamera } from './vehicle-camera.js';
const $ = (id) => document.getElementById(id);
const chapters = [
  [
    0,
    'On pad',
    'Launch ready',
    'Meridian stands at a fictional Gujarat pad. The upper stage carries a small satellite beneath the rounded carbon-fiber fairing.',
  ],
  [
    3,
    'Liftoff',
    'Powered ascent',
    'The assembled vehicle clears the tower. Both cameras follow the same replay clock.',
  ],
  [
    17,
    'Separation',
    'Stage separation',
    'The booster and upper stage part. Watch the exposed upper-stage engine as the two vehicles drift apart.',
  ],
  [
    25,
    'Fairing release',
    'Payload fairing release',
    'The fairing opens in two halves and reveals the payload. The upper stage continues while the booster begins its return.',
  ],
  [
    35,
    'Return',
    'Booster approach',
    'The booster returns to the launch pad and unfolds its legs as it descends. The upper stage continues with the small satellite.',
  ],
  [
    47,
    'Touchdown',
    'Booster touchdown',
    'The booster touches down upright on its deployed feet at the pad where the mission began.',
  ],
  [
    54,
    'Coast',
    'Orbital coast',
    'The upper stage and payload coast above Earth. The first stage remains on the land pad in Gujarat.',
  ],
];
const storageKey = 'rfl-meridian-session-1';
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(storageKey)) || {};
} catch {}
let time = Number.isFinite(saved.time) ? Math.min(60, Math.max(0, saved.time)) : 0,
  rate = [0.5, 1, 2, 4].includes(saved.rate) ? saved.rate : 1;
let mode = ['auto', 'upper', 'booster', 'hangar'].includes(saved.mode) ? saved.mode : 'auto',
  showPaths = saved.paths !== false,
  exploded = saved.exploded === true;
let playing = false,
  last = 0,
  frame = 0,
  chapter = -1,
  queued = false,
  globe,
  vehicle,
  expanded = null;
const clock = (n) => '00:' + String(Math.floor(n)).padStart(2, '0');
const replayClock = (n) => (n >= 60 ? '01:00' : clock(n));
const params = new URLSearchParams(location.search),
  at = params.get('at');
if (at !== null && at !== '' && Number.isFinite(+at)) time = Math.max(0, Math.min(60, +at));
const cameras = {};
const detailNames = ['stack', 'payload', 'joint', 'gear', 'aft'];
const aftPose = [0, 0.03, 1.15];
let detail = detailNames.includes(saved.detail) ? saved.detail : 'stack';
if (detailNames.includes(params.get('detail'))) detail = params.get('detail');
if (['auto', 'upper', 'booster', 'hangar'].includes(params.get('mode'))) mode = params.get('mode');
if (params.has('explode')) exploded = params.get('explode') === '1';
if (params.has('paths')) showPaths = params.get('paths') === '1';
if ([0.5, 1, 2, 4].includes(Number(params.get('rate')))) rate = Number(params.get('rate'));
const loading = new Set(['vehicle', 'globe']),
  lost = new Set();
const inView = { vehicle: true, globe: true };
function canDraw(kind) {
  if (!inView[kind] || lost.has(kind)) return false;
  return !expanded || expanded.id === (kind === 'globe' ? 'earthPanel' : 'vehiclePanel');
}
let worldMode = ['upper', 'booster'].includes(saved.worldMode) ? saved.worldMode : 'globe';
if (['upper', 'booster', 'globe'].includes(params.get('camera'))) worldMode = params.get('camera');
function persist() {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ time, rate, mode, worldMode, detail, exploded, paths: showPaths }),
    );
  } catch {}
}
function requestDraw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    draw();
  });
}
function draw() {
  const earth = canDraw('globe') && globe?.render(time, showPaths, worldMode);
  if (earth) {
    const tag = $('geoLabel');
    tag.hidden = !earth.anchor;
    if (earth.anchor) {
      tag.style.setProperty('--anchor-x', earth.anchor.x * 100 + '%');
      tag.style.setProperty('--anchor-y', earth.anchor.y * 100 + '%');
    }
    const p = earth.position;
    $('worldCoords').textContent =
      Math.abs(p.lat).toFixed(2) +
      '°' +
      (p.lat < 0 ? 'S' : 'N') +
      '  ' +
      Math.abs(p.lon).toFixed(2) +
      '°' +
      (p.lon < 0 ? 'W' : 'E') +
      '  ·  ' +
      (p.h / 1000).toFixed(2) +
      ' km';
    $('worldScale').textContent =
      earth.source + ' · ' + (worldMode === 'globe' ? 'symbols enlarged' : '1:1 vehicle');
  }
  $('worldCameraTag').textContent =
    'CAM 02 / ' +
    (worldMode === 'globe' ? 'GLOBAL' : worldMode === 'upper' ? 'UPPER CHASE' : 'BOOSTER CHASE');
  if (canDraw('vehicle')) vehicle?.render(time, mode, exploded, detail);
  $('missionTime').value = time;
  $('missionTime').style.setProperty('--played', (time / 60) * 100 + '%');
  $('missionClock').textContent = replayClock(time);
  $('missionTime').setAttribute('aria-valuetext', time.toFixed(1) + ' seconds of replay');
  let next = 0;
  chapters.forEach(([start], i) => {
    if (time >= start) next = i;
  });
  if (chapter !== next) {
    chapter = next;
    const buttons = [...$('chapters').children];
    buttons.forEach((b, i) => {
      if (i === chapter) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    $('chapterTitle').textContent = chapters[chapter][2];
    $('chapterNote').textContent = chapters[chapter][3];
  }
  const booster =
    time < 3
      ? 'On pad'
      : time < 17
        ? 'Attached'
        : time < 35
          ? 'Returning'
          : time < 47
            ? 'Approach'
            : 'Recovered';
  const upper =
    time < 17 ? 'Attached' : time < 25 ? 'Separated' : time < 54 ? 'Payload exposed' : 'Coasting';
  $('boosterState').textContent = booster;
  $('upperState').textContent = upper;
  $('vehicleState').textContent =
    mode === 'hangar'
      ? exploded
        ? 'Exploded assembly'
        : 'Assembled vehicle'
      : time < 17
        ? time < 3
          ? 'On the pad'
          : 'Powered ascent'
        : mode === 'booster' || (mode === 'auto' && time >= 26 && time < 49)
          ? booster
          : mode === 'auto' && time < 23
            ? 'Stage separation'
            : upper;
  $('cameraTag').textContent =
    'CAM 01 / ' +
    { auto: 'DIRECTOR', booster: 'FIRST STAGE', upper: 'UPPER STAGE', hangar: 'HANGAR' }[mode];
  $('shotType').textContent = mode === 'hangar' ? '21 m vehicle' : 'Vehicle state';
  const hideDetails = mode !== 'hangar' || !vehicle || lost.has('vehicle');
  document.querySelector('.hangar-tools').hidden = hideDetails;
  $('explode').hidden = hideDetails;
  $('explode').setAttribute('aria-pressed', String(exploded));
  $('inspect').setAttribute('aria-pressed', String(mode === 'hangar'));
  $('inspect').lastChild.textContent = mode === 'hangar' ? 'Exit hangar' : 'Inspect vehicle';
  document.querySelector('.map-legend').hidden = worldMode !== 'globe';
  $('paths').disabled = worldMode !== 'globe' || !globe || lost.has('globe');
  $('paths').setAttribute('aria-pressed', String(showPaths));
  if (!vehicle || lost.has('vehicle'))
    $('vehicleCanvas').style.backgroundImage = 'url("assets/posters/phase-' + chapter + '.webp")';
}
function updatePlay() {
  const name = playing ? 'Pause mission' : time >= 60 ? 'Replay mission' : 'Play mission',
    glyph = icon(playing ? 'pause' : time >= 60 ? 'reset' : 'play');
  $('playMission').innerHTML = glyph + '<span>' + name + '</span>';
  $('miniPlay').innerHTML = glyph;
  $('miniPlay').setAttribute('aria-label', name);
}
function pause() {
  playing = false;
  cancelAnimationFrame(frame);
  updatePlay();
  persist();
}
function seek(t) {
  pause();
  time = Math.min(60, Math.max(0, t));
  draw();
  updatePlay();
  persist();
}
function toggle() {
  if (playing) {
    pause();
    return;
  }
  if (time >= 60) time = 0;
  if (mode === 'hangar') setMode('auto');
  playing = true;
  last = performance.now();
  updatePlay();
  function tick(now) {
    if (!playing) return;
    time = Math.min(60, time + ((now - last) / 1000) * rate);
    last = now;
    draw();
    if (time >= 60) pause();
    else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
function setMode(value) {
  mode = value;
  $('viewMode').value = value;
  if (value === 'hangar') pause();
  requestDraw();
  persist();
}
chapters.forEach(([t, name]) => {
  const b = document.createElement('button');
  b.innerHTML = '<small>' + replayClock(t) + '</small>' + name;
  b.setAttribute('aria-label', 'Seek to ' + name + ' at ' + t + ' seconds');
  b.onclick = () => {
    if (mode === 'hangar') setMode('auto');
    seek(t);
  };
  $('chapters').append(b);
});
$('detailFocus').value = detail;
$('detailFocus').onchange = (e) => {
  detail = e.target.value;
  if (detail === 'aft') vehicle?.orbit.restore(aftPose);
  else vehicle?.orbit.reset();
  requestDraw();
  persist();
};
$('viewMode').value = mode;
$('worldMode').value = worldMode;
$('worldMode').onchange = (e) => {
  worldMode = e.target.value;
  requestDraw();
  persist();
};
$('missionRate').value = rate;
$('playMission').onclick = $('miniPlay').onclick = toggle;
$('missionTime').oninput = (e) => seek(+e.target.value);
$('missionRate').onchange = (e) => {
  rate = +e.target.value;
  persist();
};
$('paths').onclick = () => {
  showPaths = !showPaths;
  requestDraw();
  persist();
};
$('viewMode').onchange = (e) => setMode(e.target.value);
$('inspect').onclick = () => setMode(mode === 'hangar' ? 'auto' : 'hangar');
$('explode').onclick = () => {
  exploded = !exploded;
  requestDraw();
  persist();
};
for (const b of document.querySelectorAll('[data-action]'))
  b.onclick = () => {
    const o = cameras[b.dataset.camera]?.orbit;
    if (o) {
      if (b.dataset.action === 'reset') o.reset();
      else o.zoom(b.dataset.action === 'zoom-in' ? 1.16 : 1 / 1.16);
    }
  };
const transport = document.querySelector('.timeline-panel');
const transportAnchor = document.createComment('mission transport');
transport.before(transportAnchor);
function expand(panel) {
  if (expanded) {
    const target = expanded;
    expanded = null;
    target.classList.remove('expanded');
    transportAnchor.after(transport);
    target.inert = false;
    target.removeAttribute('role');
    target.removeAttribute('aria-modal');
    for (const e of document.querySelectorAll('[data-inert-by-view]')) {
      e.inert = false;
      delete e.dataset.inertByView;
    }
    const b = target.querySelector('[data-expand]');
    b.setAttribute(
      'aria-label',
      'Expand ' + (target.id === 'earthPanel' ? 'Earth' : 'vehicle') + ' view',
    );
    b.focus();
  } else {
    expanded = panel;
    panel.classList.add('expanded');
    panel.append(transport);
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    let child = panel;
    while (child.parentElement && child.parentElement !== document.documentElement) {
      for (const sib of child.parentElement.children) {
        if (sib !== child && !sib.inert) {
          sib.inert = true;
          sib.dataset.inertByView = '';
        }
      }
      child = child.parentElement;
    }
    const b = panel.querySelector('[data-expand]');
    b.setAttribute('aria-label', 'Close expanded view');
    b.focus();
  }
  requestDraw();
}
document
  .querySelectorAll('[data-expand]')
  .forEach((b) => (b.onclick = () => expand($(b.dataset.expand))));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && expanded) expand(expanded);
});
window.addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
new ResizeObserver(requestDraw).observe($('vehicleCanvas'));
new ResizeObserver(requestDraw).observe($('globeCanvas'));
let shareTimer;
$('shareView').onclick = async () => {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('camera', worldMode);
  url.searchParams.set('at', time.toFixed(2));
  url.searchParams.set('mode', mode);
  url.searchParams.set('detail', detail);
  url.searchParams.set('explode', exploded ? '1' : '0');
  url.searchParams.set('paths', showPaths ? '1' : '0');
  url.searchParams.set('rate', rate);
  for (const kind of ['globe', 'vehicle']) {
    const pose = cameras[kind]?.orbit.state;
    if (pose)
      url.searchParams.set(
        kind + 'Pose',
        [pose.yaw, pose.pitch, pose.zoom].map((v) => v.toFixed(4)).join(','),
      );
  }
  if (expanded) url.searchParams.set('focus', expanded.id === 'earthPanel' ? 'world' : 'vehicle');
  try {
    await navigator.clipboard.writeText(url.href);
    $('shareView').textContent = 'Copied';
    clearTimeout(shareTimer);
    shareTimer = setTimeout(() => {
      $('shareView').innerHTML = icon('external') + 'Copy view link';
    }, 1700);
  } catch {
    window.prompt('Copy this view link', url.href);
  }
};
updatePlay();
draw();
if (params.get('focus') === 'world') expand($('earthPanel'));
if (params.get('focus') === 'vehicle') expand($('vehiclePanel'));

const visibility = new IntersectionObserver((entries) => {
  for (const entry of entries)
    inView[entry.target.id === 'globeCanvas' ? 'globe' : 'vehicle'] = entry.isIntersecting;
  requestDraw();
});
visibility.observe($('vehicleCanvas'));
visibility.observe($('globeCanvas'));

function updateCameraStatus() {
  const vehicleActive = Boolean(vehicle && !lost.has('vehicle')),
    globeActive = Boolean(globe && !lost.has('globe'));
  for (const [kind, active] of [
    ['vehicle', vehicleActive],
    ['globe', globeActive],
  ]) {
    for (const button of document.querySelectorAll('[data-camera="' + kind + '"]'))
      button.disabled = !active;
  }
  $('inspect').disabled = $('viewMode').disabled = !vehicleActive;
  $('worldMode').disabled = !globeActive;
  $('globeCanvas').classList.toggle('earth-poster', !globeActive);
  if (vehicleActive) $('vehicleCanvas').style.backgroundImage = '';
  if (!globeActive) {
    $('geoLabel').hidden = true;
    $('worldCoords').textContent = '';
    $('worldScale').textContent = loading.has('globe') ? 'Loading globe…' : 'Reference still';
  }
  $('rendererStatus').hidden = vehicleActive && globeActive;
  $('rendererStatus').textContent = loading.size
    ? 'Loading 3D cameras…'
    : vehicleActive && globeActive
      ? ''
      : 'One or more 3D cameras are unavailable. Rendered stills accompany the chapter replay.';
  requestDraw();
}
async function initializeCamera(kind, create) {
  const canvas = $(kind + 'Canvas');
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost.add(kind);
    pause();
    updateCameraStatus();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost.delete(kind);
    updateCameraStatus();
  });
  try {
    const view = await create(canvas, requestDraw);
    cameras[kind] = view;
    if (kind === 'globe') globe = view;
    else vehicle = view;
    const pose = params.get(kind + 'Pose');
    if (pose) view.orbit.restore(pose.split(',').map(Number));
    else if (kind === 'vehicle' && mode === 'hangar' && detail === 'aft') view.orbit.restore(aftPose);
  } catch {
    if (kind === 'vehicle' && mode === 'hangar') setMode('auto');
  } finally {
    loading.delete(kind);
    updateCameraStatus();
  }
}
await Promise.all([
  initializeCamera('globe', createGlobe),
  initializeCamera('vehicle', createVehicleCamera),
]);
draw();
