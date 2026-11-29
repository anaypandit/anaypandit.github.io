import { createGlobe, cameraLimits } from './globe.js';
import { createVehicleCamera } from './vehicle-camera.js';
import { missionPosition, launchSite } from './world-state.js';
import { siteImagery } from './site-surface.js';
import { missionSeconds, replayFrame, boundsFor, formatTime } from './mission-clock.js';
import { freeFlightPosition, freeFlightChapters, freeFlightEnd } from './free-flight.js';
const $ = (id) => document.getElementById(id);
const sections = [...document.querySelectorAll('.section-nav a')].map(link => [link, document.querySelector(link.hash)]);
const locator = siteImagery.find(layer => layer.file === 'cape-canaveral');
const padPin = document.querySelector('.meridian-pad');
padPin.style.left = 100 * (launchSite.lon - locator.west) / (locator.east - locator.west) + '%';
padPin.style.top = 100 * (locator.north - launchSite.lat) / (locator.north - locator.south) + '%';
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
    'The booster comes to rest on its deployed feet. Its landing hardstand is about 190 m northeast of the launch stand.',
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
const coastNotes = {
  'Main engine cutoff': ['Main engine cutoff', 'The first-stage engine is off. Both stages are still joined until separation.', 'first-cutoff'],
  'Return coast': ['Coasting toward the Cape', 'Boostback is complete. The booster coasts toward atmospheric entry while the upper stage continues downrange.', 'return-coast'],
  'Atmospheric descent': ['Atmospheric descent', 'The entry burn is complete. The booster descends on its grid fins before the final engine relight.', 'atmospheric-descent'],
};
const params = new URLSearchParams(location.search);
const requestedFlight = params.get('flight');
const hasExplicitFlight = ['physics', 'illustrated'].includes(requestedFlight);
// Older shared moments omitted the mode and were recorded on the recovery clock.
const legacyMoment = !requestedFlight && ['at', 'met'].some(key => {
  const value = params.get(key);
  return value !== null && value.trim() !== '' && Number.isFinite(Number(value));
});
let flightMode = requestedFlight === 'physics' ? 'physics' : 'illustrated';
const unguidedBounds = { start: boundsFor('physics').start, end: freeFlightEnd.elapsed };
const playbackBounds = () => flightMode === 'physics'
  ? unguidedBounds
  : boundsFor('illustrated');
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
  const { paths, detail, exploded } = legacy;
  return { paths, detail, exploded };
}
const saved = restoreFlight(flightMode);
const rates = [...$('missionRate').options].map(option => Number(option.value));
let time = hasExplicitFlight && Number.isFinite(saved.time) ? Math.min(60, Math.max(0, saved.time)) : 0;
let rate = 1;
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
const at = params.get('at');
const met = params.get('met');
let chapters = flightMode === 'physics' ? freeFlightChapters : illustratedChapters;
if (at !== null && at !== '' && Number.isFinite(+at)) time = Math.max(0, Math.min(60, +at));
let elapsed;
function setElapsed(seconds) {
  const { start, end } = playbackBounds();
  elapsed = Math.max(start, Math.min(end, seconds));
  // Shared mission times retain eight decimal places.
  if (flightMode === 'physics' && end - elapsed < 0.5e-8) {
    elapsed = end;
    time = freeFlightEnd.frame;
  } else time = replayFrame(elapsed, flightMode);
}
setElapsed(met !== null && met !== '' && Number.isFinite(+met) ? +met : missionSeconds(time, flightMode));
const cameras = {};
const detailNames = ['stack', 'payload', 'joint', 'gear', 'aft'];
const aftPose = [0, 0.03, 1.15];
// View across the two aprons so the tower and landing pad remain distinct on phones.
const padViewAngles = [0.74, 0.68];
let detail = detailNames.includes(saved.detail) ? saved.detail : 'stack';
if (detailNames.includes(params.get('detail'))) detail = params.get('detail');
if (params.has('explode')) exploded = params.get('explode') === '1';
if (params.has('paths')) showPaths = params.get('paths') === '1';
if (rates.includes(Number(params.get('rate')))) rate = Number(params.get('rate'));
const loading = new Set(),
  lost = new Set();
const inView = { vehicle: true, globe: true };
function canDraw(kind) {
  if (!inView[kind] || lost.has(kind)) return false;
  if (expanded) return expanded.id === (kind === 'globe' ? 'earthPanel' : 'vehiclePanel');
  return !$(kind === 'globe' ? 'flight' : 'vehicle').hidden;
}
const hasCameraLink = ['camera', 'at', 'met', 'play', 'focus', 'earthPose', 'range', 'mode'].some(key => params.has(key));
// An explicit flight-mode link may resume that flight's camera. The home page
// always starts with the Vehicle framing, including visits from older sessions.
const resumeCamera = hasExplicitFlight && !hasCameraLink && saved.openingOverview !== true;
let worldMode = resumeCamera && ['upper', 'site'].includes(saved.worldMode) ? saved.worldMode : 'booster';
if (['upper', 'booster', 'site'].includes(params.get('camera'))) worldMode = params.get('camera');
else if (['upper', 'booster'].includes(params.get('mode'))) worldMode = params.get('mode');
const savedPose = Array.isArray(saved.earthPose) && saved.earthPose.length === 3 && saved.earthPose.every(Number.isFinite)
  ? saved.earthPose : null;
// Merely visiting the fresh launch view must not overwrite an earlier flight.
let sessionEngaged = hasExplicitFlight || legacyMoment;
function persist() {
  sessionEngaged = true;
  try {
    const pose = globe?.orbit.state;
    localStorage.setItem(
      sessionKey(flightMode),
      JSON.stringify({ time, worldMode, detail, exploded, flightMode, paths: showPaths,
        earthPose: pose ? [pose.yaw, pose.pitch, pose.distance] : resumeCamera ? savedPose : null }),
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
      const selected = Math.abs(Math.log(distance / preset)) < 0.01;
      button.setAttribute('aria-pressed', String(selected));
    }
  }
  $('worldCameraTag').textContent = worldMode === 'site' ? 'CAPE CANAVERAL / SITE' : time < 17 ? 'MERIDIAN / STACK' : worldMode === 'booster' ? 'MERIDIAN / BOOSTER' : 'MERIDIAN / UPPER STAGE';
  if (canDraw('vehicle')) vehicle?.render(time, 'hangar', exploded, detail);
  const stamp = formatTime(elapsed), { start, end } = playbackBounds();
  $('clockPrefix').textContent = elapsed < 0 ? 'T−' : 'T+';
  $('flightElapsed').textContent = stamp.replace('−', '');
  $('missionTime').value = elapsed;
  $('missionTime').style.setProperty('--played', ((elapsed - start) / (end - start)) * 100 + '%');
  $('missionClock').textContent = stamp;
  $('missionTime').setAttribute('aria-valuetext', stamp.replace('−', '') + (elapsed < 0 ? ' before liftoff' : ' after liftoff'));
  let next = 0;
  chapters.forEach(([start], i) => {
    if (time >= start) next = i;
  });
  if (chapter !== next) {
    chapter = next;
    $('chapters').selectedIndex = chapter;
  }
  const coast = flightMode === 'illustrated' ? coastNotes[state.boosterPhase] : undefined;
  const title = coast?.[0] ?? chapters[chapter][2];
  const note = coast?.[1] ?? chapters[chapter][3];
  if ($('chapterTitle').textContent !== title) $('chapterTitle').textContent = title;
  if ($('chapterNote').textContent !== note) $('chapterNote').textContent = note;
  $('boosterState').textContent = state.boosterPhase;
  $('upperState').textContent = state.upperPhase;
  $('recoveryLink').hidden = flightMode !== 'physics' || !state.booster.grounded;
  $('vehicleState').textContent = exploded ? 'Exploded assembly' : 'Assembled vehicle';
  const hideDetails = !vehicle || lost.has('vehicle');
  document.querySelector('.hangar-tools').hidden = hideDetails;
  $('explode').hidden = hideDetails;
  $('explode').setAttribute('aria-pressed', String(exploded));
  document.querySelector('.map-legend').hidden = !showPaths || !earth || earth.distance < 1000 || (time < 3 && earth.distance > 4e6);
  $('paths').setAttribute('aria-pressed', String(showPaths));
  if (!$('flight').hidden && (!globe || lost.has('globe'))) {
    const poster = flightMode === 'physics' ? 'physics-phase-' + chapter : coast?.[2] ?? illustratedChapters[chapter][4];
    $('globeCanvas').style.backgroundImage = 'url("assets/posters/' + poster + '.webp?v=lc5")';
  }
}
function updatePlay() {
  const complete = elapsed >= playbackBounds().end;
  const name = playing ? 'Pause mission' : complete ? 'Replay mission' : 'Play mission',
    glyph = icon(playing ? 'pause' : complete ? 'reset' : 'play');
  $('playMission').innerHTML = glyph + '<span>' + name + '</span>';
  $('miniPlay').innerHTML = glyph;
  $('miniPlay').setAttribute('aria-label', name);
  $('quickPlay').innerHTML = glyph;
  $('quickPlay').setAttribute('aria-label', name);
  $('quickPlay').title = name;
  $('playStatus').textContent = playing ? 'Playing' : complete ? 'Complete' : time === 0 ? 'Ready' : 'Paused';
  $('playStatus').classList.toggle('running', playing);
}
function pause() {
  const wasPlaying = playing;
  playing = false;
  cancelAnimationFrame(frame);
  updatePlay();
  if (wasPlaying) persist();
}
function seek(seconds) {
  pause();
  setElapsed(seconds);
  draw();
  updatePlay();
  persist();
}
function toggle() {
  if (playing) {
    pause();
    return;
  }
  if (elapsed >= playbackBounds().end) setElapsed(playbackBounds().start);
  if (expanded === $('vehiclePanel')) expand(expanded);
  playing = true;
  sessionEngaged = true;
  last = performance.now();
  updatePlay();
  function tick(now) {
    if (!playing) return;
    setElapsed(elapsed + ((now - last) / 1000) * rate);
    last = now;
    draw();
    if (elapsed >= playbackBounds().end) pause();
    else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
function buildChapters() {
  chapters = flightMode === 'physics' ? freeFlightChapters : illustratedChapters;
  const modelLink = $('modelNoteLink');
  modelLink.textContent = $('flightMode').selectedOptions[0].textContent;
  modelLink.setAttribute('href', flightMode === 'physics' ? '#physics-notes' : '#recovery-notes');
  chapter = -1;
  const { start, end } = playbackBounds();
  $('missionTime').min = start;
  $('missionTime').max = end;
  $('endClock').textContent = formatTime(end);
  $('chapters').replaceChildren();
  for (const [t, name] of chapters) {
    const stamp = formatTime(missionSeconds(t, flightMode));
    const estimate = flightMode === 'illustrated' && name === 'Turnaround' ? '≈' : '';
    $('chapters').add(new Option(name + ' · ' + estimate + stamp, String(t)));
  }
}
$('chapters').onchange = () => seek(missionSeconds(Number($('chapters').value), flightMode));
$('flightMode').value = flightMode;
buildChapters();
function selectFlight(mode, seconds) {
  pause();
  flightMode = mode;
  $('flightMode').value = mode;
  setElapsed(seconds);
  buildChapters();
  draw();
  updatePlay();
  persist();
}
$('flightMode').onchange = (e) => {
  const mode = e.target.value;
  selectFlight(mode, missionSeconds(time, mode));
  const url = new URL(location.href);
  url.searchParams.set('flight', flightMode);
  if (url.searchParams.has('met')) url.searchParams.set('met', String(Number(elapsed.toFixed(8))));
  url.searchParams.delete('play');
  history.replaceState(null, '', url);
};
$('recoveryLink').onclick = e => {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  const url = new URL(e.currentTarget.href);
  selectFlight('illustrated', Number(url.searchParams.get('met')));
  worldMode = $('worldMode').value = url.searchParams.get('camera');
  rate = Number(url.searchParams.get('rate'));
  $('missionRate').value = rate;
  stopDistanceMove();
  globe?.orbit.setDistance(Number(url.searchParams.get('range')));
  if (!expanded) expand($('earthPanel'));
  history.replaceState(null, '', url);
  draw();
  $('miniPlay').focus({ preventScroll: true });
  toggle();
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
  worldMode = e.target.value;
  requestDraw();
  persist();
};
$('missionRate').value = rate;
$('playMission').onclick = $('miniPlay').onclick = $('quickPlay').onclick = toggle;
$('missionTime').oninput = (e) => seek(+e.target.value);
$('missionTime').onkeydown = e => {
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    const { start, end } = playbackBounds();
    seek(e.key === 'Home' ? start : end);
    return;
  }
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const step = e.shiftKey ? 10 : 1;
  seek(elapsed + (e.key === 'ArrowLeft' ? -step : step));
};
$('missionRate').onchange = (e) => {
  rate = +e.target.value;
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
  if (distance === 400) {
    worldMode = 'site';
    if (globe) globe.orbit.restore([...padViewAngles, globe.orbit.state.distance]);
  }
  else if (worldMode === 'site') worldMode = 'booster';
  $('worldMode').value = worldMode;
  persist();
  changeDistance(distance);
};
distanceSlider.oninput = () => {
  sessionEngaged = true;
  stopDistanceMove();
  globe?.orbit.setDistance(cameraLimits.min * (cameraLimits.max / cameraLimits.min) ** (distanceSlider.value / 1000));
};
for (const event of ['wheel', 'pointerdown', 'keydown'])
  $('globeCanvas').addEventListener(event, () => {
    sessionEngaged = true;
    stopDistanceMove();
  }, { passive: true });
$('explode').onclick = () => {
  exploded = !exploded;
  requestDraw();
  persist();
};
for (const b of document.querySelectorAll('[data-action]'))
  b.onclick = () => {
    sessionEngaged = true;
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
window.addEventListener('pagehide', () => { if (sessionEngaged) persist(); });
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
  url.searchParams.set('met', String(Number(elapsed.toFixed(8))));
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
  const inspectionOnly = !hasCameraLink && !['flight', 'paths', 'rate'].some(key => params.has(key))
    && ['detail', 'explode', 'vehiclePose'].some(key => params.has(key));
  const defaultSection = studioLink || inspectionOnly ? 'vehicle' : 'flight';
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
  if (target?.closest('#references')) {
    target.scrollIntoView({ block: 'start' });
  } else if (!target || sections.some(([, section]) => target === section)) window.scrollTo(0, 0);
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
      if (params.get('camera') === 'site') {
        const distance = Number.isFinite(meters) && meters > 0 ? meters : 400;
        view.orbit.restore([...padViewAngles, distance]);
      } else if (Number.isFinite(meters) && meters > 0) view.orbit.setDistance(meters);
      else if (params.get('camera') === 'globe') view.orbit.setDistance(24000000);
      else if (resumeCamera && savedPose) view.orbit.restore(savedPose);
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
if (params.get('play') === '1' && !document.hidden && !$('flight').hidden && expanded !== $('vehiclePanel') && elapsed < playbackBounds().end) toggle();
