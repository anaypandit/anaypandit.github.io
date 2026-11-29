// The renderer's 0–60 cue positions also identify frames in older shared links.
// The public clock runs in seconds relative to liftoff, independently of frame rate.
export function smooth(t, start, end) {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x ** 3 * (10 + x * (-15 + 6 * x));
}

// Original animation clock. The unguided experiment integrates on these seconds.
export function flightSeconds(frame) {
  const coast = Math.max(0, frame - 48);
  const x = Math.min(1, coast / 6);
  const extraCoast = 6 * (x ** 3 - 0.5 * x ** 4) + Math.max(0, coast - 6);
  return Math.max(0, frame - 3) + 76 * smooth(frame, 4, 16) + 205 * smooth(frame, 24, 46) + 11 * extraCoast;
}
const sourceSeconds = frame => frame < 3 ? frame - 3 : flightSeconds(frame);

// NASA's approximate PACE launch milestones, 8 February 2024. The final
// interval is an exhibit extension showing 72 seconds of unpowered coast.
const recovery = [
  [0, -3], [3, 0], [16.5, 139], [17, 143], [22, 150], [26, 156],
  [30, 196], [32, 255], [36, 346], [38, 371], [40, 418], [47, 452],
  [54, 620], [60, 692],
].map(([frame, elapsed]) => ({ frame, elapsed, source: sourceSeconds(frame) }));

const bounds = {
  illustrated: Object.freeze({ start: recovery[0].elapsed, end: recovery.at(-1).elapsed }),
  physics: Object.freeze({ start: -3, end: flightSeconds(60) }),
};
export const boundsFor = mode => bounds[mode] ?? bounds.illustrated;

export function missionSeconds(frame, mode = 'illustrated') {
  frame = Math.max(0, Math.min(60, frame));
  const seconds = sourceSeconds(frame);
  if (mode === 'physics' || frame <= 3) return seconds;
  const i = recovery.findIndex(point => point.frame >= frame);
  const a = recovery[i - 1], b = recovery[i];
  return a.elapsed + (b.elapsed - a.elapsed) * ((seconds - a.source) / (b.source - a.source));
}

export function replayFrame(elapsed, mode = 'illustrated') {
  const { start, end } = boundsFor(mode);
  elapsed = Math.min(end, Math.max(start, elapsed));
  if (elapsed <= 0) return elapsed + 3;
  if (elapsed === end) return 60;
  let low = 3, high = 60, source = elapsed;
  if (mode !== 'physics') {
    const i = recovery.findIndex(point => point.elapsed >= elapsed);
    const a = recovery[i - 1], b = recovery[i];
    if (b.elapsed === elapsed) return b.frame;
    low = a.frame;
    high = b.frame;
    source = a.source + (b.source - a.source) * ((elapsed - a.elapsed) / (b.elapsed - a.elapsed));
  }
  // Invert the strictly increasing source clock, including its curved intervals.
  for (let i = 0; i < 44; i++) {
    const mid = (low + high) / 2;
    if (sourceSeconds(mid) < source) low = mid;
    else high = mid;
  }
  return high;
}

export function formatTime(seconds) {
  const whole = seconds < 0 ? Math.ceil(-seconds) : Math.floor(seconds);
  return (seconds < 0 ? '−' : '') + String(Math.floor(whole / 60)).padStart(2, '0')
    + ':' + String(whole % 60).padStart(2, '0');
}
