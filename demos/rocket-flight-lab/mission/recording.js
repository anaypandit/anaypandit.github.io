const required = ['time_s', 'altitude_m', 'vertical_velocity_m_s'];
const optional = { m: 'mass_kg', a: 'net_acceleration_m_s2', q: 'dynamic_pressure_Pa', phase: 'phase' };
export function parseRecording(text) {
  // CSV quoting supports doubled quotes, embedded commas, and CRLF.
  const table = [];
  let row = [],
    field = '',
    quoted = false,
    closed = false;
  const pushRow = () => {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) table.push(row);
    row = [];
    field = '';
    closed = false;
  };
  const content = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (quoted) {
      if (c === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
      continue;
    }
    if (c === ',') {
      row.push(field);
      field = '';
      closed = false;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && content[i + 1] === '\n') i++;
      pushRow();
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || c === '"') throw Error('Malformed CSV quotation.');
    else field += c;
  }
  if (quoted) throw Error('The CSV ends inside a quoted field.');
  pushRow();
  const header = (table.shift() || []).map((s) => s.trim());
  if (new Set(header).size !== header.length) throw Error('Each CSV column must have a unique name.');
  for (const name of required)
    if (!header.includes(name)) throw Error('Missing required column ' + name + '.');
  if (table.length < 2) throw Error('A recording needs at least two samples.');
  const indexes = Object.fromEntries(header.map((name, i) => [name, i]));
  const geo = ['latitude_deg', 'longitude_deg', 'ellipsoid_height_m'];
  const georeferenced = geo.every((name) => name in indexes);
  if (!georeferenced && geo.some((name) => name in indexes))
    throw Error(
      'Geographic tracks require latitude_deg, longitude_deg, and ellipsoid_height_m together.',
    );
  let last = -Infinity;
  const vals = table.map((cells, i) => {
    const n = i + 2;
    if (cells.length !== header.length) throw Error('Row ' + n + ' has the wrong number of columns.');
    const number = (name) => {
      const value = cells[indexes[name]].trim();
      if (!value || !Number.isFinite(Number(value)))
        throw Error('Row ' + n + ' has an invalid ' + name + '.');
      return Number(value);
    };
    const t = number('time_s');
    if (t <= last) throw Error('Time must increase on row ' + n + '.');
    last = t;
    const entry = { t, sourceTime: t, h: number('altitude_m'), v: number('vertical_velocity_m_s') };
    for (const [key, name] of Object.entries(optional))
      if (name in indexes && cells[indexes[name]].trim() !== '')
        entry[key] = key === 'phase' ? cells[indexes[name]] : number(name);
    if (georeferenced) {
      entry.lat = number(geo[0]);
      entry.lon = number(geo[1]);
      entry.geoHeight = number(geo[2]);
      if (
        Math.abs(entry.lat) > 90 ||
        Math.abs(entry.lon) > 180 ||
        entry.geoHeight <= -6356752 ||
        entry.geoHeight > 1e8
      )
        throw Error('Row ' + n + ' is outside the supported Earth coordinate range.');
    }
    return entry;
  });
  const origin = vals[0].t;
  for (const r of vals) r.t -= origin;
  if (!Number.isFinite(vals.at(-1).t))
    throw Error('The recording duration exceeds the supported numeric range.');
  for (const key of ['h', 'v']) {
    let low = 0,
      high = 0;
    for (const r of vals) {
      low = Math.min(low, r[key]);
      high = Math.max(high, r[key]);
    }
    if (!Number.isFinite(high - low) || Math.max(Math.abs(low), high) > 1e100)
      throw Error('Channel values exceed the supported chart range.');
  }
  return { rows: vals, flying: false, georeferenced };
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
