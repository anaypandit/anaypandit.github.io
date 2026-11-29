import { createGlobe, cameraLimits, openingEarthRange } from './globe.js';
import { createVehicleCamera } from './vehicle-camera.js';
import { missionPosition } from './world-state.js';
import { freeFlightPosition, freeFlightChapters } from './free-flight.js';
const $ = (id) => document.getElementById(id);
const sections = [...document.querySelectorAll('.section-nav a')].map(link => [link, document.querySelector(link.hash)]);
const illustratedChapters = [
  [
    0,
    'On pad',
    'Launch ready',
    'Follow the illustrated flight from the launch tower to the separate circular landing pad.',
    'phase-0',
  ],
  [
    3,
    'Liftoff',
    'Powered ascent',
    'Meridian rises clear of the tower, then leans east. The flight path curves downrange over the Atlantic.',
    'phase-1',
  ],
  [
    17,
    'Separation',
    'Stage separation',
    'Both stages carry their ascent velocity through release. A small separation impulse opens a gap while gravity acts on both.',
    'phase-2',
  ],
  [
    20,
    'Turnaround',
    'Booster turnaround',
    'The booster turns end over end while it keeps moving downrange. The upper stage carries the payload onward.',
    'phase-3',
  ],
  [
    26,
    'Boostback',
    'Boostback burn',
    'After the flip, the booster relights to turn its path back toward the Cape. The engine then shuts down for the coast.',
    'phase-4',
  ],
  [
    36,
    'Entry burn',
    'Atmospheric entry',
    'The booster descends engine-first. A brief relight slows its descent, then it continues through the air with its grid fins deployed.',
    'phase-entry',
  ],
  [
    40,
    'Landing burn',
    'Landing burn',
    'The booster relights over the circular hardstand. Watch the legs open and the single plume shorten as the illustrated landing ends.',
    'phase-5',
  ],
  [
    47,
    'Touchdown',
    'Booster touchdown',
    'The booster comes to rest on its deployed feet. Its landing hardstand is about 190 m east-southeast of the launch stand.',
    'phase-6',
  ],
  [
    54,
    'Coast',
    'Orbital coast',
    'The upper stage and payload coast over the Atlantic. The first stage stands on the landing pad at Cape Canaveral.',
    'phase-7',
  ],
];
const params = new URLSearchParams(location.search);
let flightMode = params.get('flight') === 'physics' ? 'physics' : 'illustrated';
const sessionKey = mode => 'rfl-meridian-session-3-' + mode;
function readSession(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  return null;
}
function restoreFlight(mode) {
  const current = readSession(sessionKey(mode));
  if (current) return current;
  const legacy = readSession('rfl-meridian-session-2') ?? {};
  if (legacy.flightMode === mode) return legacy;
  const { rate, paths, detail, exploded } = legacy;
  return { rate, paths, detail, exploded };
}
const saved = restoreFlight(flightMode);
let time = Number.isFinite(saved.time) ? Math.min(60, Math.max(0, saved.time)) : 0,
  rate = [0.5, 1, 2, 4].includes(saved.rate) ? saved.rate : 1;
let showPaths = saved.paths !== false,
  exploded = saved.exploded === true;
let playing = false,
  last = 0,
  frame = 0,
  chapter = -1,
  queued = false,
  globe,
  vehicle,
  expanded = null;
let globeReady, vehicleReady;
const clock = (n) => '00:' + String(Math.floor(n)).padStart(2, '0');
const replayClock = (n) => (n >= 60 ? '01:00' : clock(n));
const at = params.get('at');
let chapters = flightMode === 'physics' ? freeFlightChapters : illustratedChapters;
if (at !== null && at !== '' && Number.isFinite(+at)) time = Math.max(0, Math.min(60, +at));
const cameras = {};
const detailNames = ['stack', 'payload', 'joint', 'gear', 'aft'];
const aftPose = [0, 0.03, 1.15];
let detail = detailNames.includes(saved.detail) ? saved.detail : 'stack';
if (detailNames.includes(params.get('detail'))) detail = params.get('detail');
if (params.has('explode')) exploded = params.get('explode') === '1';
if (params.has('paths')) showPaths = params.get('paths') === '1';
if ([0.5, 1, 2, 4].includes(Number(params.get('rate')))) rate = Number(params.get('rate'));
const loading = new Set(),
  lost = new Set();
const inView = { vehicle: true, globe: true };
function canDraw(kind) {
  if (!inView[kind] || lost.has(kind)) return false;
  if (expanded) return expanded.id === (kind === 'globe' ? 'earthPanel' : 'vehiclePanel');
  return !$(kind === 'globe' ? 'flight' : 'vehicle').hidden;
}
let worldMode = ['upper', 'site'].includes(saved.worldMode) ? saved.worldMode : 'booster';
if (['upper', 'booster', 'site'].includes(params.get('camera'))) worldMode = params.get('camera');
else if (['upper', 'booster'].includes(params.get('mode'))) worldMode = params.get('mode');
const hasCameraLink = ['camera', 'at', 'play', 'focus', 'earthPose', 'range', 'mode'].some(key => params.has(key));
const savedPose = Array.isArray(saved.earthPose) && saved.earthPose.length === 3 && saved.earthPose.every(Number.isFinite)
  ? saved.earthPose : null;
let openingOverview = !hasCameraLink && time === 0 && worldMode === 'booster' && (!savedPose || saved.openingOverview === true);
function persist() {
  try {
    const pose = globe?.orbit.state;
    localStorage.setItem(
      sessionKey(flightMode),
      JSON.stringify({ time, rate, worldMode, detail, exploded, flightMode, paths: showPaths,
        earthPose: pose ? [pose.yaw, pose.pitch, pose.distance] : savedPose, openingOverview }),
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
  const state = (flightMode === 'physics' ? freeFlightPosition : missionPosition)(time);
  const earth = canDraw('globe') && globe?.render(time, showPaths, worldMode, flightMode);
  if (earth) {
    $('worldCameraTag').parentElement.hidden = earth.distance > 4e6;
    const tag = $('geoLabel');
    tag.hidden = !earth.anchor || earth.distance < 1800;
    if (!tag.hidden) {
      tag.textContent = time < 3 && earth.distance > 1000000 ? 'Cape Canaveral'
        : worldMode === 'site' ? 'Meridian site' : time < 17 ? 'Meridian' : worldMode === 'booster' ? 'Booster' : 'Upper stage';
      tag.style.setProperty('--anchor-x', earth.anchor.x * 100 + '%');
      tag.style.setProperty('--anchor-y', earth.anchor.y * 100 + '%');
      tag.dataset.side = earth.anchor.x > .68 ? 'left' : 'right';
    }
    for (const [key, label] of siteLabels) {
      const anchor = earth.siteAnchors?.[key];
      label.hidden = !anchor;
      if (anchor) {
        label.style.left = (anchor.x * 100) + '%';
        label.style.top = (anchor.y * 100) + '%';
        label.style.setProperty('--label-shift', anchor.shiftX + 'px');
      }
    }
    const p = earth.position, precision = p.h < 5000 ? 5 : 2;
    $('worldCoords').textContent = Math.abs(p.lat).toFixed(precision) + '°' + (p.lat < 0 ? 'S' : 'N')
      + '  ' + Math.abs(p.lon).toFixed(precision) + '°' + (p.lon < 0 ? 'W' : 'E')
      + '  ·  ' + (p.h / 1000).toFixed(2) + ' km';
    $('worldScale').textContent = 'WGS 84 · 1:1 scale';
    const distance = earth.distance;
    const formatted = distance >= 1000
      ? (distance / 1000).toLocaleString('en-US', { maximumFractionDigits: distance < 10000 ? 1 : 0 }) + ' km'
      : Math.round(distance) + ' m';
    $('distanceRange').value = 1000 * Math.log(distance / cameraLimits.min) / Math.log(cameraLimits.max / cameraLimits.min);
    $('distanceRange').style.setProperty('--range-progress', $('distanceRange').value / 10 + '%');
    $('distanceRange').setAttribute('aria-valuetext', formatted);
    $('distanceValue').textContent = formatted;
    for (const button of distanceButtons) {
      const preset = Number(button.dataset.range);
      const selected = Math.abs(Math.log(distance / preset)) < 0.01 || (preset === 24000000 && openingOverview);
      button.setAttribute('aria-pressed', String(selected));
    }
  }
  $('worldCameraTag').textContent = worldMode === 'site' ? 'CAPE CANAVERAL / SITE' : time < 17 ? 'MERIDIAN / STACK' : worldMode === 'booster' ? 'MERIDIAN / BOOSTER' : 'MERIDIAN / UPPER STAGE';
  if (canDraw('vehicle')) vehicle?.render(time, 'hangar', exploded, detail);
  const elapsed = Math.floor(state.seconds);
  $('flightElapsed').textContent = String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(elapsed % 60).padStart(2, '0');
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
    revealChapter();
    $('chapterTitle').textContent = chapters[chapter][2];
    $('chapterNote').textContent = chapters[chapter][3];
  }
  $('boosterState').textContent = state.boosterPhase;
  $('upperState').textContent = state.upperPhase;
  $('recoveryLink').hidden = flightMode !== 'physics' || !state.booster.grounded;
  const focusUpper = worldMode === 'upper' && !state.attached;
  const firing = (focusUpper ? state.upperLight : state.boosterLight) > 0;
  const engine = $('engineReadout');
  engine.textContent = (focusUpper ? 'S2' : 'S1') + ' · ' + (focusUpper ? state.upperPhase : state.boosterPhase);
  engine.classList.toggle('firing', firing);
  $('vehicleState').textContent = exploded ? 'Exploded assembly' : 'Assembled vehicle';
  const hideDetails = !vehicle || lost.has('vehicle');
  document.querySelector('.hangar-tools').hidden = hideDetails;
  $('explode').hidden = hideDetails;
  $('explode').setAttribute('aria-pressed', String(exploded));
  document.querySelector('.map-legend').hidden = !showPaths || !earth || earth.distance < 1000 || (time < 3 && earth.distance > 4e6);
  $('paths').setAttribute('aria-pressed', String(showPaths));
  if (!$('flight').hidden && (!globe || lost.has('globe'))) {
    const poster = flightMode === 'physics' ? 'physics-phase-' + chapter : illustratedChapters[chapter][4];
    $('globeCanvas').style.backgroundImage = 'url("assets/posters/' + poster + '.webp")';
  }
}
function updatePlay() {
  const name = playing ? 'Pause mission' : time >= 60 ? 'Replay mission' : 'Play mission',
    glyph = icon(playing ? 'pause' : time >= 60 ? 'reset' : 'play');
  $('playMission').innerHTML = glyph + '<span>' + name + '</span>';
  $('miniPlay').innerHTML = glyph;
  $('miniPlay').setAttribute('aria-label', name);
  $('quickPlay').innerHTML = glyph;
  $('quickPlay').setAttribute('aria-label', name);
  $('quickPlay').title = name;
  $('playStatus').textContent = playing ? 'Playing' : time >= 60 ? 'Complete' : time === 0 ? 'Ready' : 'Paused';
  $('playStatus').classList.toggle('running', playing);
}
function pause() {
  playing = false;
  cancelAnimationFrame(frame);
  updatePlay();
  persist();
}
function seek(t) {
  pause();
  if (t > 0 && openingOverview) changeDistance(55, 1100);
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
  if (expanded === $('vehiclePanel')) expand(expanded);
  if (openingOverview) changeDistance(55, 1800);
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
function revealChapter() {
  const rail = $('chapters');
  const button = rail.children[chapter];
  if (!button || rail.scrollWidth <= rail.clientWidth) return;
  const bounds = rail.getBoundingClientRect(), item = button.getBoundingClientRect();
  if (item.left < bounds.left) rail.scrollLeft += item.left - bounds.left;
  else if (item.right > bounds.right) rail.scrollLeft += item.right - bounds.right;
}
function buildChapters() {
  chapters = flightMode === 'physics' ? freeFlightChapters : illustratedChapters;
  chapter = -1;
  $('chapters').replaceChildren();
  $('chapters').style.setProperty('--chapter-count', chapters.length);
  for (const [t, name] of chapters) {
    const b = document.createElement('button');
    const stamp = document.createElement('small');
    stamp.textContent = replayClock(t);
    b.append(stamp, name);
    b.setAttribute('aria-label', 'Seek to ' + name + ' at ' + Number(t.toFixed(2)) + ' seconds');
    b.onclick = () => {
      if (expanded === $('vehiclePanel')) expand(expanded);
      seek(t);
    };
    $('chapters').append(b);
  }
}
buildChapters();
$('flightMode').value = flightMode;
$('flightMode').onchange = (e) => {
  pause();
  flightMode = e.target.value;
  const url = new URL(location.href);
  url.searchParams.set('flight', flightMode);
  url.searchParams.delete('play');
  history.replaceState(null, '', url);
  buildChapters();
  draw();
  persist();
};
$('detailFocus').value = detail;
$('detailFocus').onchange = (e) => {
  detail = e.target.value;
  if (detail === 'aft') vehicle?.orbit.restore(aftPose);
  else vehicle?.orbit.reset();
  requestDraw();
  persist();
};
$('worldMode').value = worldMode;
$('worldMode').onchange = (e) => {
  if (openingOverview) changeDistance(e.target.value === 'site' ? 400 : 55);
  worldMode = e.target.value;
  requestDraw();
  persist();
};
$('missionRate').value = rate;
$('playMission').onclick = $('miniPlay').onclick = $('quickPlay').onclick = toggle;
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
let inspectorOpener = $('inspect');
$('profileInspect').onclick = () => {
  inspectorOpener = $('profileInspect');
  expand($('vehiclePanel'));
};
const siteLabels = [['launch', $('launchLabel')], ['landing', $('landingLabel')]];
const distanceButtons = [...document.querySelectorAll('[data-range]')];
const distanceSlider = $('distanceRange');
let distanceFrame = 0;
function stopDistanceMove() {
  openingOverview = false;
  cancelAnimationFrame(distanceFrame);
}
function changeDistance(target, duration = 750) {
  stopDistanceMove();
  if (!globe) return;
  const start = performance.now(), from = Math.log(globe.orbit.state.distance), to = Math.log(target);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    globe.orbit.setDistance(target);
    return;
  }
  function step(now) {
    const t = Math.min(1, (now - start) / duration), ease = t * t * (3 - 2 * t);
    globe.orbit.setDistance(Math.exp(from + (to - from) * ease));
    if (t < 1) distanceFrame = requestAnimationFrame(step);
  }
  distanceFrame = requestAnimationFrame(step);
}
for (const button of distanceButtons) button.onclick = () => {
  const distance = Number(button.dataset.range);
  if (distance === 400) worldMode = 'site';
  else if (worldMode === 'site') worldMode = 'booster';
  $('worldMode').value = worldMode;
  persist();
  changeDistance(distance);
};
distanceSlider.oninput = () => {
  stopDistanceMove();
  globe?.orbit.setDistance(cameraLimits.min * (cameraLimits.max / cameraLimits.min) ** (distanceSlider.value / 1000));
};
for (const event of ['wheel', 'pointerdown', 'keydown'])
  $('globeCanvas').addEventListener(event, stopDistanceMove, { passive: true });
$('explode').onclick = () => {
  exploded = !exploded;
  requestDraw();
  persist();
};
for (const b of document.querySelectorAll('[data-action]'))
  b.onclick = () => {
    stopDistanceMove();
    const o = cameras[b.dataset.camera]?.orbit;
    if (o) {
      if (b.dataset.action === 'reset') o.reset();
      else o.zoom(b.dataset.action === 'zoom-in' ? 1.16 : 1 / 1.16);
    }
  };
const transport = document.querySelector('.timeline-panel');
const transportAnchor = document.createComment('mission transport');
transport.before(transportAnchor);
const shareAnchor = document.createComment('share view');
$('shareView').before(shareAnchor);
const studioAnchor = document.createComment('inline vehicle inspector');
$('vehiclePanel').before(studioAnchor);
function placeShareButton() {
  if (expanded === $('vehiclePanel') || !$('vehicle').hidden) $('studioShare').append($('shareView'));
  else shareAnchor.after($('shareView'));
}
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
    if (target === $('vehiclePanel')) {
      studioAnchor.after(target);
      inspectorOpener.focus({ preventScroll: true });
    } else b.focus();
  } else {
    if (panel === $('vehiclePanel')) {
      pause();
      document.body.append(panel);
      vehicleReady ??= initializeCamera('vehicle', createVehicleCamera);
    }
    expanded = panel;
    panel.classList.add('expanded');
    if (panel === $('earthPanel')) panel.append(transport);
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
  placeShareButton();
  updateCameraStatus();
  revealChapter();
}
document
  .querySelectorAll('[data-expand]')
  .forEach((b) => (b.onclick = () => {
    if (!expanded && b.id === 'inspect') inspectorOpener = b;
    expand($(b.dataset.expand));
  }));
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
  url.searchParams.set('flight', flightMode);
  url.searchParams.set('at', time.toFixed(2));
  if (expanded === $('vehiclePanel')) url.searchParams.set('mode', 'hangar');
  url.searchParams.set('detail', detail);
  url.searchParams.set('explode', exploded ? '1' : '0');
  url.searchParams.set('paths', showPaths ? '1' : '0');
  url.searchParams.set('rate', rate);
  for (const kind of ['globe', 'vehicle']) {
    const pose = cameras[kind]?.orbit.state;
    if (pose)
      url.searchParams.set(
        (kind === 'globe' ? 'earth' : 'vehicle') + 'Pose',
        [pose.yaw, pose.pitch, kind === 'globe' ? pose.distance : pose.zoom].map((v) => v.toFixed(4)).join(','),
      );
  }
  if (expanded) url.searchParams.set('focus', expanded.id === 'earthPanel' ? 'world' : 'vehicle');
  else if (!$('vehicle').hidden) url.hash = 'vehicle';
  try {
    await navigator.clipboard.writeText(url.href);
    $('shareView').textContent = 'Copied';
    clearTimeout(shareTimer);
    shareTimer = setTimeout(() => {
      $('shareView').innerHTML = icon('link') + 'Copy view link';
    }, 1700);
  } catch {
    window.prompt('Copy this view link', url.href);
  }
};
let activeSection;
function selectSection() {
  const target = $(location.hash.slice(1));
  const studioLink = params.get('focus') === 'vehicle' || params.get('mode') === 'hangar';
  const flightLink = hasCameraLink || ['flight', 'paths', 'rate'].some(key => params.has(key));
  const defaultSection = flightLink && !studioLink ? 'flight' : 'vehicle';
  const sectionId = target?.closest('#flight, #vehicle, #site')?.id || (target && activeSection) || defaultSection;
  activeSection = sectionId;
  for (const [link, section] of sections) {
    section.hidden = section.id !== sectionId;
    if (section.hidden) link.removeAttribute('aria-current');
    else link.setAttribute('aria-current', 'location');
  }
  if (sectionId === 'flight') globeReady ??= initializeCamera('globe', createGlobe);
  else {
    if (playing) pause();
    if (sectionId === 'vehicle') vehicleReady ??= initializeCamera('vehicle', createVehicleCamera);
  }
  placeShareButton();
  updateCameraStatus();
  if (target === $('references')) $('references').open = true;
  if (!target || sections.some(([, section]) => target === section)) window.scrollTo(0, 0);
  if (!target && sectionId === 'flight' && params.get('focus') === 'world') expand($('earthPanel'));
  if (!target && sectionId === 'vehicle' && studioLink) expand($('vehiclePanel'));
}
window.addEventListener('hashchange', () => {
  if (expanded) expand(expanded);
  selectSection();
});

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
  $('worldMode').disabled = $('paths').disabled = distanceSlider.disabled = !globeActive;
  for (const button of distanceButtons) button.disabled = !globeActive;
  if (globeActive) $('globeCanvas').style.backgroundImage = '';
  if (!globeActive) {
    $('worldCameraTag').parentElement.hidden = false;
    $('geoLabel').hidden = true;
    for (const [, label] of siteLabels) label.hidden = true;
    $('worldCoords').textContent = '';
    $('worldScale').textContent = loading.has('globe') ? 'Loading Earth…' : 'Chapter still';
  }
  const studio = expanded === $('vehiclePanel') || !$('vehicle').hidden;
  const active = studio ? vehicleActive : globeActive;
  $('rendererStatus').hidden = active;
  $('rendererStatus').textContent = loading.has(studio ? 'vehicle' : 'globe')
    ? 'Loading 3D view…'
    : studio ? '3D vehicle inspection is unavailable on this device.'
    : '3D graphics are unavailable. Rendered stills accompany the chapter replay.';
  $('studioStatus').hidden = !studio || active;
  $('studioStatus').textContent = $('rendererStatus').textContent;
  requestDraw();
}
async function initializeCamera(kind, create) {
  const canvas = $(kind + 'Canvas');
  loading.add(kind);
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
    const pose = params.get((kind === 'globe' ? 'earth' : 'vehicle') + 'Pose');
    if (pose) view.orbit.restore(pose.split(',').map(Number));
    else if (kind === 'vehicle' && detail === 'aft') view.orbit.restore(aftPose);
    else if (kind === 'globe') {
      const meters = Number(params.get('range'));
      if (Number.isFinite(meters) && meters > 0) view.orbit.setDistance(meters);
      else if (params.get('camera') === 'globe') view.orbit.setDistance(24000000);
      else if (openingOverview) view.orbit.setDistance(openingEarthRange);
      else if (!hasCameraLink && savedPose) view.orbit.restore(savedPose);
    }
  } catch (error) {
    console.warn('3D camera unavailable', kind, error.message);
  } finally {
    loading.delete(kind);
    updateCameraStatus();
  }
}
updatePlay();
selectSection();
await (globeReady ?? vehicleReady);
draw();
if (params.get('play') === '1' && !document.hidden && !$('flight').hidden && expanded !== $('vehiclePanel') && time < 60) toggle();
