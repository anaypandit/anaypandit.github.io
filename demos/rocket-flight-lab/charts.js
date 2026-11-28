'use strict';
function createFlightCharts(chart, onSeek) {
  const orange = '#ff895e',
    mint = '#8fc7b2',
    grid = '#30373d',
    label = '#9ba6af';
  const sparkKeys = ['h', 'v', 'm', 'a'];
  let run,
    pinned,
    key = 'h',
    cursor = null,
    horizontal = null,
    vertical = null;
  const sparks = new Map();
  const lastTime = (r) => r.rows.at(-1).t;
  function bounds(series, field) {
    let min = Infinity,
      max = -Infinity;
    for (const rows of series)
      for (const row of rows) {
        min = Math.min(min, row[field]);
        max = Math.max(max, row[field]);
      }
    return { min, max };
  }
  function path(rows, field, x, y, limit) {
    const stride = Math.max(1, Math.ceil(rows.length / limit)),
      points = [];
    for (let i = 0; i < rows.length; i += stride) points.push(rows[i]);
    if (points.at(-1) !== rows.at(-1)) points.push(rows.at(-1));
    return points
      .map((r, i) => (i ? 'L' : 'M') + x(r.t).toFixed(2) + ' ' + y(r[field]).toFixed(2))
      .join(' ');
  }
  function tickStep(range, target) {
    const raw = range / target,
      order = 10 ** Math.floor(Math.log10(raw)),
      scaled = raw / order;
    return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10) * order;
  }
  function number(value) {
    if (Math.abs(value) >= 1e6) return (value / 1e6).toFixed(1) + 'M';
    if (Math.abs(value) >= 1e3) return +(value / 1e3).toFixed(1) + 'k';
    return Number(value.toFixed(2)).toString();
  }
  function setCursor(row) {
    cursor = row;
    if (!horizontal || !vertical) return;
    const cx = horizontal.x(row.t),
      cy = vertical(row[key]);
    const line = chart.querySelector('.time-line'),
      marker = chart.querySelector('.marker');
    line.setAttribute('x1', cx);
    line.setAttribute('x2', cx);
    marker.setAttribute('cx', cx);
    marker.setAttribute('cy', cy);
    for (const [field, spark] of sparks) {
      spark.marker.setAttribute('cx', spark.x(row.t));
      spark.marker.setAttribute('cy', spark.y(row[field]));
      spark.clip.setAttribute('width', spark.x(row.t));
    }
  }
  function renderProfile() {
    if (!run) return;
    const width = Math.round(chart.getBoundingClientRect().width),
      height = 183;
    if (width < 1) return;
    const pad = { l: 42, r: 17, t: 23, b: 28 };
    const xEnd = Math.max(lastTime(run), pinned ? lastTime(pinned) : 0, 0.01);
    const { min, max } = bounds(pinned ? [run.rows, pinned.rows] : [run.rows], key);
    const low = Math.min(min, 0),
      high = Math.max(1, max);
    const dy = tickStep(high - low, 4),
      y0 = Math.floor(low / dy) * dy,
      y1 = Math.ceil(high / dy) * dy;
    const x = (t) => pad.l + (t / xEnd) * (width - pad.l - pad.r),
      y = (v) => height - pad.b - ((v - y0) / (y1 - y0)) * (height - pad.t - pad.b);
    horizontal = { x, start: pad.l, end: width - pad.r, duration: xEnd };
    vertical = y;
    let svg =
      '<defs><linearGradient id="areaFill" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="' +
      orange +
      '" stop-opacity=".17"/><stop offset="1" stop-color="' +
      orange +
      '" stop-opacity=".008"/></linearGradient></defs>';
    const txt = (xx, yy, s, anchor = 'start') =>
      '<text x="' +
      xx +
      '" y="' +
      yy +
      '" text-anchor="' +
      anchor +
      '" fill="' +
      label +
      '" font-family="IBM Plex Mono,monospace" font-size="9">' +
      s +
      '</text>';
    for (let v = y0; v <= y1 + dy * 0.01; v += dy) {
      svg +=
        '<path d="M' +
        pad.l +
        ' ' +
        y(v) +
        ' H' +
        (width - pad.r) +
        '" stroke="' +
        grid +
        '" stroke-dasharray="3 4"/>' +
        txt(pad.l - 8, y(v) + 3, number(v), 'end');
    }
    const dx = tickStep(xEnd, width < 430 ? 4 : 7);
    for (let t = 0; t <= xEnd + dx * 0.001; t += dx) {
      svg +=
        '<path d="M' +
        x(t) +
        ' ' +
        pad.t +
        ' V' +
        (height - pad.b) +
        '" stroke="' +
        grid +
        '" opacity=".5" stroke-dasharray="2 5"/>' +
        txt(x(t), height - 10, number(t) + 's', 'middle');
    }
    svg += txt(pad.l - 8, 12, key === 'h' ? 'm' : 'm/s', 'end');
    const d = path(run.rows, key, x, y, width * 2);
    svg +=
      '<path d="' +
      d +
      ' L' +
      x(lastTime(run)) +
      ' ' +
      y(0) +
      ' L' +
      x(0) +
      ' ' +
      y(0) +
      ' Z" fill="url(#areaFill)"/>';
    if (pinned)
      svg +=
        '<path d="' +
        path(pinned.rows, key, x, y, width * 2) +
        '" fill="none" stroke="' +
        mint +
        '" stroke-width="2" stroke-dasharray="5 4"/>';
    svg +=
      '<path d="' +
      d +
      '" fill="none" stroke="' +
      orange +
      '" stroke-width="2.2" stroke-linejoin="round"/>';
    if (key === 'h' && run.flying && !run.truncated) {
      const ax = x(run.apogee.t),
        ay = y(run.apogee.h);
      svg +=
        '<circle cx="' +
        ax +
        '" cy="' +
        ay +
        '" r="3" fill="' +
        orange +
        '"/>' +
        txt(ax, Math.max(11, ay - 9), 'APOGEE', 'middle');
    }
    svg +=
      '<line class="time-line" y1="' +
      pad.t +
      '" y2="' +
      (height - pad.b) +
      '" stroke="#e5e5df" stroke-dasharray="3 4" opacity=".55"/><circle class="marker" r="4" fill="#fff1e5" stroke="#9b5037" stroke-width="1.5"/>';
    chart.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    chart.innerHTML = svg;
    chart.setAttribute(
      'aria-label',
      (key === 'h' ? 'Altitude in meters' : 'Vertical velocity in meters per second') +
        ' against mission time in seconds. ' +
        (pinned ? 'Includes a pinned comparison.' : ''),
    );
    if (cursor) setCursor(cursor);
  }
  function renderSparks() {
    sparks.clear();
    for (const field of sparkKeys) {
      const svg = document.getElementById('spark-' + field),
        w = 104,
        h = 30;
      if (!svg) continue;
      const { min, max } = bounds([run.rows], field);
      const x = (t) => 3 + (t / lastTime(run)) * (w - 6),
        y = (v) => (max > min ? h - 3 - ((v - min) / (max - min)) * (h - 6) : h / 2);
      const d = path(run.rows, field, x, y, 175),
        c = field === 'm' ? mint : orange;
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.innerHTML =
        '<defs><clipPath id="clip-' +
        field +
        '"><rect width="0" height="30"/></clipPath></defs><path d="' +
        d +
        '" fill="none" stroke="' +
        c +
        '" opacity=".65" stroke-width="1.3"/><path d="' +
        d +
        '" fill="none" stroke="' +
        c +
        '" stroke-width="2" clip-path="url(#clip-' +
        field +
        ')"/><circle r="2.6" fill="' +
        c +
        '"/>';
      sparks.set(field, { x, y, marker: svg.querySelector('circle'), clip: svg.querySelector('rect') });
    }
  }
  chart.addEventListener('click', (event) => {
    if (!horizontal) return;
    const xx = event.clientX - chart.getBoundingClientRect().left;
    onSeek(
      Math.max(
        0,
        Math.min(
          lastTime(run),
          ((xx - horizontal.start) / (horizontal.end - horizontal.start)) * horizontal.duration,
        ),
      ),
    );
  });
  new ResizeObserver(renderProfile).observe(chart);
  return {
    setRun(value, reference) {
      const changed = value !== run;
      run = value;
      pinned = reference;
      cursor = changed ? run.rows[0] : cursor;
      if (changed) renderSparks();
      renderProfile();
    },
    setQuantity(value) {
      key = value;
      renderProfile();
    },
    setCursor,
  };
}
