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

function stencil(g, label, x, y, size, color = '#d8dce0') {
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px monospace';
  g.fillText(label, x, y);
}

function verticalMark(g, label, x, top, step, size) {
  g.save();
  g.textAlign = 'center';
  g.fillStyle = '#e9ebea';
  g.font = '500 ' + size + 'px sans-serif';
  [...label].forEach((letter, i) => g.fillText(letter, x, top + i * step));
  g.restore();
}

function tricolour(g, x, y) {
  const width = 106, height = 69, stripe = height / 3;
  for (const [i, color] of ['#ec984b', '#e9e9e4', '#298754'].entries()) {
    g.fillStyle = color;
    g.fillRect(x - width / 2, y + i * stripe, width, stripe);
  }
  g.save();
  g.translate(x, y + height / 2);
  g.strokeStyle = '#202a60';
  g.lineWidth = 1.3;
  g.beginPath();
  g.arc(0, 0, 9, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    g.moveTo(0, 0);
    g.lineTo(Math.cos(angle) * 9, Math.sin(angle) * 9);
  }
  g.lineWidth = 0.65;
  g.stroke();
  g.restore();
}

// Broad vertical light sources give dark curved lacquer a legible, camera-dependent reflection.
function lacquerReflections() {
  const g = canvas(256, 128);
  const sky = g.createLinearGradient(0, 0, 0, 128);
  for (const [stop, color] of [[0, '#a4b5c3'], [.47, '#879192'], [.56, '#424a4e'], [1, '#24282c']])
    sky.addColorStop(stop, color);
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  for (const [x, w, strength] of [[24, 25, 0.95], [111, 12, 0.8], [187, 33, 0.9]]) {
    const light = g.createLinearGradient(x, 0, x + w, 0);
    light.addColorStop(0, 'rgba(241,239,229,0)');
    light.addColorStop(0.45, 'rgba(241,239,229,' + strength + ')');
    light.addColorStop(0.65, 'rgba(241,239,229,' + strength + ')');
    light.addColorStop(1, 'rgba(241,239,229,0)');
    g.fillStyle = light;
    g.fillRect(x, 22, w, 76);
  }
  const map = texture(g);
  map.mapping = T.EquirectangularReflectionMapping;
  return map;
}

function paintSurface(part, reflections) {
  const width = 768;
  const height = { booster: 1536, upper: 688, fairing: 688 }[part];
  const g = canvas(width, height);
  const rand = seeded(height + part.length);
  const woven = part === 'fairing';
  const pixels = g.createImageData(width, height);
  // Alternating two-over-two bundles give the nose a diagonal twill at close range.
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let value = 38 + 3 * (rand() - 0.5);
      if (woven) {
        const warp = (Math.floor(x / 7) + Math.floor(y / 7)) % 4 < 2;
        const thread = (warp ? x : y) % 7;
        value = 29 + (warp ? 25 : 0) + 12 * Math.sin(Math.PI * thread / 7)
          + (thread % 2) * 3 + rand() * 2;
      }
      pixels.data[i] = value;
      pixels.data[i + 1] = value + 2;
      pixels.data[i + 2] = value + 4;
      pixels.data[i + 3] = 255;
    }
  g.putImageData(pixels, 0, 0);
  const rows = {
    booster: [0.06, 0.34, 0.68, 0.94],
    upper: [0.06, 0.48, 0.94],
    fairing: [0.94],
  }[part];
  for (const fraction of rows) {
    const y = Math.round(fraction * height);
    g.fillStyle = '#282c2e';
    g.fillRect(0, y, width, 2);
    g.fillStyle = '#52575a';
    g.fillRect(0, y + 2, width, 1);
  }
  if (!woven) {
    // The hull carries Meridian lettering. The Indian tricolour references the design's origin.
    for (const x of [65, 449]) {
      if (part === 'booster') {
        verticalMark(g, 'MERIDIAN', x, 124, 83, 73);
        stencil(g, 'RFL  /  02', x - 30, 1240, 11, '#929a9c');
      } else {
        tricolour(g, x, 68);
        verticalMark(g, 'RFL', x, 292, 88, 70);
        stencil(g, '02', x - 10, 566, 17);
      }
    }
    // Fine access-panel outlines stay secondary to the continuous satin silhouette.
    for (const [x, y] of [[width * 0.34, height * 0.26], [width * 0.82, height * 0.79]]) {
      g.fillStyle = '#373c3e';
      g.fillRect(x, y, 50, 61);
      g.strokeStyle = '#5b6062';
      g.lineWidth = 1;
      g.strokeRect(x, y, 50, 61);
      g.fillStyle = '#989c9b';
      for (const dx of [4, 45])
        for (const dy of [4, 55]) g.fillRect(x + dx, y + dy, 1.7, 1.7);
      g.fillStyle = '#777e80';
      g.fillRect(x + 7, y + 12, 19, 1.5);
    }
  }
  return new T.MeshPhysicalMaterial({
    map: texture(g),
    envMap: reflections,
    metalness: woven ? 0.29 : 0.48,
    roughness: woven ? 0.33 : 0.31,
    clearcoat: woven ? 0.47 : 0.34,
    clearcoatRoughness: woven ? 0.23 : 0.29,
  });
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
  if (!finishes) {
    const reflections = lacquerReflections();
    finishes = {
      booster: paintSurface('booster', reflections),
      upper: paintSurface('upper', reflections),
      fairing: paintSurface('fairing', reflections),
      blanket: insulation(),
      cells: solarCells(),
    };
  }
  return finishes;
}
