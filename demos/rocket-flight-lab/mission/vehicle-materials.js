import * as T from '../vendor/three.module.min.js';

let finishes;

function canvas(width, height) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  return image.getContext('2d');
}

function texture(context) {
  const map = new T.CanvasTexture(context.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function stencil(g, label, x, y, size, color = '#384147') {
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px monospace';
  g.fillText(label, x, y);
}

function paintSurface(part) {
  const width = 768;
  const height = { booster: 1536, upper: 688, fairing: 688 }[part];
  const g = canvas(width, height);
  const rand = seeded(height + part.length);
  g.fillStyle = part === 'fairing' ? '#e9e9e4' : '#dedfd9';
  g.fillRect(0, 0, width, height);
  // Fine paint grain and subtle variation between adjacent sheets remain visible when zoomed in.
  const pixels = g.getImageData(0, 0, width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (rand() - 0.5) * 7;
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += grain;
  }
  g.putImageData(pixels, 0, 0);
  const rows = {
    booster: [0.04, 0.17, 0.35, 0.55, 0.75, 0.94],
    upper: [0.06, 0.27, 0.58, 0.89],
    fairing: [0.48, 0.91],
  }[part];
  for (let strip = 0; strip < 8; strip++) {
    const x = (strip * width) / 8;
    g.fillStyle = strip % 3 === 1 ? 'rgba(255,255,247,.09)' : 'rgba(86,90,84,.028)';
    g.fillRect(x, 0, width / 8, height);
    g.fillStyle = 'rgba(104,108,105,.31)';
    g.fillRect(x, 0, 1, height);
  }
  for (const fraction of rows) {
    const y = Math.round(fraction * height);
    g.fillStyle = '#a6aca7';
    g.fillRect(0, y, width, 1.6);
    g.fillStyle = '#efefe8';
    g.fillRect(0, y + 2, width, 1.3);
    for (let x = 6; x < width; x += 13) {
      g.fillStyle = 'rgba(99,105,101,.58)';
      g.fillRect(x, y - 3, 1.6, 1.6);
    }
  }

  if (part === 'booster') {
    const patina = g.createLinearGradient(0, height * 0.68, 0, height);
    patina.addColorStop(0, 'rgba(85,78,67,0)');
    patina.addColorStop(0.77, 'rgba(103,93,76,.10)');
    patina.addColorStop(1, 'rgba(63,56,48,.46)');
    g.fillStyle = patina;
    g.fillRect(0, height * 0.68, width, height * 0.32);
    for (let i = 0; i < 65; i++) {
      const x = rand() * width,
        y = height * (0.87 + rand() * 0.1);
      const streak = g.createLinearGradient(x, y, x, height);
      streak.addColorStop(0, 'rgba(71,63,48,0)');
      streak.addColorStop(1, 'rgba(71,63,48,.06)');
      g.fillStyle = streak;
      g.fillRect(x, y, rand() * 4 + 1, height - y);
    }
    g.fillStyle = '#c96536';
    g.fillRect(0, 103, width, 47);
    g.fillStyle = '#565957';
    g.fillRect(0, 152, width, 5);
    for (const x of [95, 479]) {
      g.save();
      g.translate(x, 843);
      g.rotate(-Math.PI / 2);
      g.fillStyle = '#303b40';
      g.font = 'bold 71px sans-serif';
      g.fillText('MERIDIAN', 0, 0);
      g.restore();
      stencil(g, 'RFL / 02', x - 48, 965, 21);
      g.fillRect(x - 48, 977, 97, 3);
      stencil(g, 'STAGE 01', x - 48, 1001, 12);
    }
  }

  if (part === 'upper') {
    for (let j = 0; j < 16; j++) {
      if (j % 2 === 0) {
        g.fillStyle = '#42484a';
        g.fillRect((j * width) / 16, 45, width / 16, 18);
      }
    }
    for (const x of [56, 440]) {
      stencil(g, '02', x, 282, 69);
      stencil(g, 'MERIDIAN', x, 305, 15);
      g.fillRect(x, 314, 66, 2);
    }
  }

  if (part === 'fairing') {
    g.fillStyle = '#bf6039';
    g.fillRect(0, height * (1 - 0.52 / 3.5), width, (height * 0.09) / 3.5);
    for (const x of [24, 408]) {
      g.save();
      g.translate(x, height * 0.6);
      g.fillStyle = '#b85833';
      for (let j = 0; j < 3; j++) {
        g.beginPath();
        g.moveTo(j * 12, 0);
        g.lineTo(j * 12 + 15, -23);
        g.lineTo(j * 12 + 23, -23);
        g.lineTo(j * 12 + 8, 0);
        g.fill();
      }
      g.restore();
      stencil(g, 'RFL–02', x, height * 0.6 + 18, 12);
    }
  }

  // Small inspection covers are painted on the cylindrical skin and follow its curvature.
  for (const [x, y] of [
    [width * 0.35, height * 0.38],
    [width * 0.86, height * 0.81],
  ]) {
    const scale = part === 'booster' ? 1 : 0.73;
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    g.fillStyle = '#d0d2ca';
    g.fillRect(0, 0, 53, 65);
    g.strokeStyle = '#777f7b';
    g.lineWidth = 1.5;
    g.strokeRect(0, 0, 53, 65);
    for (const ix of [3, 48])
      for (const iy of [4, 58]) {
        g.fillStyle = '#7e827c';
        g.fillRect(ix, iy, 2.5, 2.5);
      }
    g.fillStyle = '#c19369';
    g.fillRect(9, 11, 33, 5);
    g.fillStyle = '#777d79';
    for (let i = 0; i < 4; i++) g.fillRect(10, 27 + i * 5, 22 - (i % 2) * 6, 1.8);
    g.restore();
  }
  const map = texture(g);
  return new T.MeshStandardMaterial({ map, metalness: 0.2, roughness: 0.5 });
}

function insulation() {
  const g = canvas(256, 256),
    relief = canvas(256, 256),
    rand = seeded(72);
  const data = g.createImageData(256, 256),
    bump = relief.createImageData(256, 256);
  // Smooth foil between narrow creases. The bump texture catches the light as the camera orbits.
  const folds = [];
  for (let i = 0; i < 64; i++) {
    const angle = rand() * Math.PI;
    folds.push({
      x: rand() * 256,
      y: rand() * 256,
      c: Math.cos(angle),
      s: Math.sin(angle),
      length: 15 + rand() * 38,
      width: 1.8 + rand() * 3.5,
      amplitude: rand() * 0.15 + 0.065,
    });
  }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      let h =
        0.48 +
        0.045 * Math.sin(y * 0.19 + Math.sin(x * 0.086) * 2.3) +
        0.035 * Math.sin(x * 0.12 - y * 0.07 + Math.cos(y * 0.17));
      for (const f of folds) {
        const dx = x - f.x,
          dy = y - f.y,
          along = (dx * f.c + dy * f.s) / f.length;
        if (Math.abs(along) >= 1) continue;
        const across = (-dx * f.s + dy * f.c + Math.sin(along * 2) * 2) / f.width;
        if (Math.abs(across) >= 2.2) continue;
        h += f.amplitude * (1 - along * along) * Math.exp(-across * across * 2);
      }
      const light = 0.89 + (h - 0.47) * 0.43 + rand() * 0.022;
      data.data[i] = 231 * light;
      data.data[i + 1] = 183 * light;
      data.data[i + 2] = 96 * light;
      data.data[i + 3] = 255;
      const v = Math.min(255, Math.round(h * 255));
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = v;
      bump.data[i + 3] = 255;
    }
  g.putImageData(data, 0, 0);
  relief.putImageData(bump, 0, 0);
  return new T.MeshStandardMaterial({
    map: texture(g),
    bumpMap: new T.CanvasTexture(relief.canvas),
    bumpScale: 0.018,
    metalness: 0.63,
    roughness: 0.36,
  });
}

function solarCells() {
  const g = canvas(224, 288);
  g.fillStyle = '#39434d';
  g.fillRect(0, 0, 224, 288);
  const palette = ['#21374d', '#2a425c', '#27364e', '#2d4354'];
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 4; x++) {
      const left = 4 + x * 54,
        top = 4 + y * 47;
      g.fillStyle = palette[(x + y * 3) % 4];
      g.fillRect(left, top, 51, 44);
      g.fillStyle = '#607185';
      for (let k = 0; k < 8; k++) g.fillRect(left + 2, top + 3 + k * 5, 47, 0.8);
      g.fillStyle = '#a9aa90';
      g.fillRect(left + 24, top + 1, 1.1, 42);
    }
  return new T.MeshStandardMaterial({ map: texture(g), metalness: 0.52, roughness: 0.27 });
}

export function vehicleFinishes() {
  if (!finishes)
    finishes = {
      booster: paintSurface('booster'),
      upper: paintSurface('upper'),
      fairing: paintSurface('fairing'),
      blanket: insulation(),
      cells: solarCells(),
    };
  return finishes;
}
