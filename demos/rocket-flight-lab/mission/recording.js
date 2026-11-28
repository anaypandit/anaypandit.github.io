const required = ['time_s', 'altitude_m', 'vertical_velocity_m_s'];
const optional = { m: 'mass_kg', a: 'net_acceleration_m_s2', q: 'dynamic_pressure_Pa', phase: 'phase' };
const coordinates = ['latitude_deg', 'longitude_deg', 'ellipsoid_height_m'];

// Consume the text a record at a time. Completed batches are yield points for the browser importer.
function* recordingBatches(text) {
  const rows = [];
  let indexes,
    columnCount,
    optionalColumns,
    georeferenced = false;
  let cells = [],
    field = '',
    quoted = false,
    closed = false,
    recordNumber = 0;
  let minimumInterval = Infinity,
    previous = -Infinity,
    origin;

  function consumeRecord() {
    cells.push(field);
    field = '';
    closed = false;
    if (cells.length === 1 && !cells[0].trim()) {
      cells = [];
      return;
    }
    recordNumber++;
    if (!indexes) {
      const header = cells.map((name) => name.trim());
      columnCount = header.length;
      if (new Set(header).size !== columnCount) throw Error('Each CSV column must have a unique name.');
      indexes = new Map(header.map((name, i) => [name, i]));
      for (const name of required)
        if (!indexes.has(name)) throw Error('Missing required column ' + name + '.');
      optionalColumns = Object.entries(optional).filter(([, name]) => indexes.has(name));
      georeferenced = coordinates.every((name) => indexes.has(name));
      if (!georeferenced && coordinates.some((name) => indexes.has(name)))
        throw Error(
          'Geographic tracks require latitude_deg, longitude_deg, and ellipsoid_height_m together.',
        );
    } else {
      if (cells.length !== columnCount)
        throw Error('Row ' + recordNumber + ' has the wrong number of columns.');
      const number = (name) => {
        const value = cells[indexes.get(name)].trim();
        const parsed = Number(value);
        if (!value || !Number.isFinite(parsed))
          throw Error('Row ' + recordNumber + ' has an invalid ' + name + '.');
        return parsed;
      };
      const sourceTime = number('time_s');
      if (sourceTime <= previous) throw Error('Time must increase on row ' + recordNumber + '.');
      minimumInterval = Math.min(minimumInterval, sourceTime - previous);
      previous = sourceTime;
      origin ??= sourceTime;
      const t = sourceTime - origin;
      if (!Number.isFinite(t) || (rows.length && t <= rows[rows.length - 1].t))
        throw Error('The sample times exceed the precision of the replay clock.');
      const entry = { t, sourceTime, h: number('altitude_m'), v: number('vertical_velocity_m_s') };
      if (Math.max(Math.abs(entry.h), Math.abs(entry.v)) > 1e100)
        throw Error('Channel values exceed the supported chart range.');
      for (const [key, name] of optionalColumns) {
        if (cells[indexes.get(name)].trim())
          entry[key] = key === 'phase' ? cells[indexes.get(name)] : number(name);
      }
      if (georeferenced) {
        entry.lat = number(coordinates[0]);
        entry.lon = number(coordinates[1]);
        entry.geoHeight = number(coordinates[2]);
        if (
          Math.abs(entry.lat) > 90 ||
          Math.abs(entry.lon) > 180 ||
          entry.geoHeight <= -6356752 ||
          entry.geoHeight > 1e8
        )
          throw Error('Row ' + recordNumber + ' is outside the supported Earth coordinate range.');
      }
      rows.push(entry);
    }
    cells = [];
  }

  let nextYield = 65536;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    if (i >= nextYield) {
      nextYield = i + 65536;
      yield;
    }
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',') {
      cells.push(field);
      field = '';
      closed = false;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      consumeRecord();
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || c === '"') throw Error('Malformed CSV quotation.');
    else field += c;
  }
  if (quoted) throw Error('The CSV ends inside a quoted field.');
  consumeRecord();
  if (rows.length < 2) throw Error('A recording needs at least two samples.');
  return { rows, flying: false, georeferenced, minimumInterval };
}

export function parseRecording(text) {
  const batches = recordingBatches(text);
  let result;
  do {
    result = batches.next();
  } while (!result.done);
  return result.value;
}

export async function parseRecordingAsync(text, isCurrent) {
  const batches = recordingBatches(text);
  let deadline = performance.now() + 8;
  while (isCurrent()) {
    const result = batches.next();
    if (result.done) return result.value;
    if (performance.now() >= deadline) {
      if (globalThis.scheduler?.yield) await scheduler.yield();
      else await new Promise((resolve) => setTimeout(resolve, 0));
      deadline = performance.now() + 8;
    }
  }
  return null;
}

export async function savedRecording(action, value) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('rocket-flight-lab', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('telemetry');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('telemetry', action === 'get' ? 'readonly' : 'readwrite'),
        store = tx.objectStore('telemetry');
      const req =
        action === 'get'
          ? store.get('last')
          : action === 'put'
            ? store.put(value, 'last')
            : store.delete('last');
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
