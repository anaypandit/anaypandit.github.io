import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { parseRecording, parseRecordingAsync } from './mission/recording.js';

const header = 'time_s,altitude_m,vertical_velocity_m_s';
test('cooperative parsing preserves quoted newlines and the normalized source clock', async () => {
  const text =
    '\uFEFF' + header + ',phase\r\n2000,1,2,"Climb, start"\r\n2000.005,5,2,"First\r\nobservation"\r\n';
  const result = await parseRecordingAsync(text, () => true);
  assert.deepEqual(result, parseRecording(text));
  assert.equal(result.rows[1].phase, 'First\r\nobservation');
  assert.equal(result.rows[1].sourceTime, 2000.005);
  assert.equal(await parseRecordingAsync(text, () => false), null);
});

test('a blank sample or an indistinguishable elapsed timestamp is rejected', () => {
  assert.throws(() => parseRecording(header + '\n10,2,1\n,,\n11,3,1'), /invalid time_s/);
  assert.throws(() => parseRecording(header + '\n-1e17,1,0\n0,2,0\n1,3,1'), /precision/);
});

test('a 240,000-sample import keeps its timestamps and can be superseded mid-parse', async () => {
  const count = 240000;
  const epoch = 1800000000;
  const lines = Array.from({ length: count }, (_, i) => {
    const time = (epoch + i / 1000).toFixed(3);
    return [time, i === 123451 ? 932 : 50, i === 105069 ? -54 : 0, 'Climb'].join(',');
  });
  const text = '\uFEFF' + header + ',phase\r\n' + lines.join('\r\n') + '\r\n';
  let current = true;
  const supersede = setTimeout(() => {
    current = false;
  }, 0);
  try {
    assert.equal(await parseRecordingAsync(text, () => current), null);
  } finally {
    clearTimeout(supersede);
  }
  const { rows } = await parseRecordingAsync(text, () => true);
  assert.equal(rows.length, count);
  assert.equal(rows[0].t, 0);
  assert.equal(rows.at(-1).sourceTime, epoch + 239.999);
  assert.equal(rows.at(-1).t, rows.at(-1).sourceTime - epoch);
  assert.equal(rows[123451].h, 932);
  assert.equal(rows[105069].v, -54);
});

test('chart decimation preserves short positive and negative peaks on irregular timestamps', () => {
  // Drive the same chart entry points used by imported recordings without a browser dependency.
  const nodes = new Map();
  const svg = {
    innerHTML: '',
    setAttribute() {},
    getBoundingClientRect: () => ({ width: 320, height: 210, left: 0 }),
    addEventListener() {},
    querySelector(selector) {
      if (!nodes.has(selector))
        nodes.set(selector, {
          setAttribute(k, v) {
            this[k] = v;
          },
        });
      return nodes.get(selector);
    },
  };
  const context = {
    document: { getElementById: () => null },
    ResizeObserver: class {
      observe() {}
    },
  };
  vm.runInNewContext(readFileSync(new URL('./charts.js', import.meta.url), 'utf8'), context);
  const charts = context.createFlightCharts(svg, () => {});
  const rows = Array.from({ length: 15001 }, (_, i) => ({
    t: i < 12000 ? i / 5000 : 20 + i / 30,
    h: 50,
    v: 0,
  }));
  rows[1234].h = 741;
  rows[919].v = -56;
  charts.setRun({ rows, flying: false }, null);
  function assertPeak(row) {
    charts.setCursor(row);
    const marker = nodes.get('.marker');
    const point = Number(marker.cx).toFixed(2) + ' ' + Number(marker.cy).toFixed(2);
    const d = svg.innerHTML.match(
      /<path d="([^"]+)" fill="none" stroke="#ff895e" stroke-width="2.2"/,
    )[1];
    assert.ok(d.includes(point), 'A time bucket omitted the observed extremum');
    assert.ok(d.split(' ').length < 1300, 'The path should remain bounded by the viewport resolution');
  }
  assertPeak(rows[1234]);
  charts.setQuantity('v');
  assertPeak(rows[919]);
});
