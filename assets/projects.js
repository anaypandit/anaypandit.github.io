// Masthead illustrations for the individual case studies.
(() => {
  const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
  const circle = r => `<circle r="${r}"/>`;
  const art = {
    'space-academy-atlas': circle(92) +
      repeat(4, i => `<ellipse rx="${20 + i * 22}" ry="92"/>`) +
      `<path d="M-92 0H92 M-80 -45H80 M-80 45H80"/>
       <g transform="rotate(-28)">
         <ellipse rx="136" ry="36"/>
         <circle cx="115" cy="19" r="6" fill="currentColor"/>
       </g>`,

    'rocket-flight-lab': repeat(9, i =>
      `<path d="M-123 103 Q-36 ${-188 + i * 18} 120 ${-72 + i * 22}"/>`) +
      '<path fill="currentColor" d="M18 -102L87 -109 34 -66 39 -87Z"/>',

    'vex-robotics': repeat(20, i =>
      `<path transform="rotate(${18 * i})" d="M-15 -93L-9 -111H9L15 -93"/>`) +
      circle(94) + circle(76) + circle(35) +
      repeat(8, i => `<circle cy="-56" r="12" transform="rotate(${45 * i})"/>`),

    'model-aviation': `<g transform="rotate(31)">
      <path d="M0 -118 Q10 -112 10 -44L114 19V33L10 10 6 77 39 99V107L0 100
               -39 107V99L-6 77 -10 10 -114 33V19L-10 -44Q-10 -112 0 -118Z"/>
      <path stroke-dasharray="4 4" d="M0 -130V125 M-128 0H128"/>${circle(96)}
    </g>`,

    mindbloom: repeat(16, i =>
      `<ellipse cy="-54" rx="27" ry="57" transform="rotate(${22.5 * i})"/>`) +
      '<circle r="11" fill="currentColor"/>',

    'focus-coach': repeat(12, i =>
      `<circle r="${30 + i * 7}" opacity="${1 - i * .06}"/>`) +
      '<circle r="12" fill="currentColor"/>',

    'financial-literacy': repeat(3, i =>
      `<g transform="translate(${i * 75 - 75} ${70 - i * 40})">
        ${repeat(3 + i * 3, j => `<ellipse cy="${-j * 10}" rx="34" ry="13"/>`)}
      </g>`) + '<path d="M-110 8L-32 -68 -8 -50 55 -113M24 -113H55V-82"/>',

    'roblox-projects': repeat(10, i =>
      `<rect x="-86" y="-86" width="172" height="172" transform="rotate(${i * 9}) scale(${1 - i * .08})"/>`)
  };

  function mark(id) {
    return `<svg class="project-mark" aria-hidden="true" viewBox="-145 -145 290 290"
      fill="none" stroke="currentColor" stroke-width="1.5">${art[id]}</svg>`;
  }


  const TAU = Math.PI * 2;
  const clamp = x => Math.min(1, Math.max(0, x));
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, x) {
    const n = clamp((x - a) / (b - a));
    return n * n * (3 - 2 * n);
  }

  // A height field gives each puff a lit, turbulent edge. Bake it once at
  // sprite resolution; the launch itself just composites textured billows.
  function rocketCloud() {
    const size = 224;
    const tile = document.createElement('canvas');
    tile.width = tile.height = size;
    const pen = tile.getContext('2d');
    const pixels = pen.createImageData(size, size);
    const field = new Float32Array(size * size);
    let seed = 417;
    for (let step = 56; step >= 1.5; step /= 2) {
      const n = Math.ceil(size / step) + 1;
      const noise = Float32Array.from({length: n * n}, () => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return (seed / 4294967296 - .5) * (step / 56) ** .78;
      });
      for (let y = 0; y < size; y++) {
        const j = Math.floor(y / step), v = smooth(0, 1, y / step - j);
        for (let x = 0; x < size; x++) {
          const i = Math.floor(x / step), u = smooth(0, 1, x / step - i);
          const k = j * n + i;
          field[y * size + x] += mix(mix(noise[k], noise[k + 1], u),
            mix(noise[k + n], noise[k + n + 1], u), v);
        }
      }
    }
    const shade = new Float32Array(field.length);
    for (let p = 0; p < field.length; p++) {
      const x = (p % size) / size - .5, y = Math.floor(p / size) / size - .5;
      const r = x * x + y * y;
      shade[p] = .76 - 4.25 * r + field[p] * .86;
      pixels.data[p * 4 + 3] = 255 * smooth(-.12, .22, shade[p]) * (1 - smooth(.112, .233, r));
    }
    for (let p = 0; p < field.length; p++) {
      const near = shade[p - size * 4 - 2] ?? -.4;
      const far = shade[p - size * 20 - 9] ?? -.62;
      const light = clamp(.49 + (shade[p] - near) * .78 + (shade[p] - far) * .58 + field[p] * .2);
      pixels.data[p * 4] = 88 + 166 * light;
      pixels.data[p * 4 + 1] = 60 + 165 * light;
      pixels.data[p * 4 + 2] = 59 + 144 * light;
    }
    pen.putImageData(pixels, 0, 0);
    return tile;
  }

  function rocket(ctx, w, h, t) {
    if (t <= 0 || t >= 1.5) return;
    const cloud = rocket.sprite ??= rocketCloud();
    const unit = Math.min(h / 760, w / 410);
    const lift = Math.max(0, (t - .21) / .56) ** 2;
    const pad = .86 * h, engine = pad - lift * h;
    const fire = smooth(.08, .25, t);
    const heat = fire * (1 - smooth(.72, .96, t));
    const clear = smooth(1, 1.5, t);
    function gradient(g, stops) {
      stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
      return g;
    }
    function box(x, y, width, height, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    }
    function glow(x, y, r, hot, warm) {
      box(x - r, y - r, 2 * r, 2 * r,
        gradient(ctx.createRadialGradient(x, y, 0, x, y, r), [hot, warm, '#ff6b0000']));
    }
    function puff(x, y, diameter, spin) {
      const d = diameter;
      if (d < 1 || y + d * .65 < 0 || x + d * .65 < -w / 2 || x - d * .65 > w / 2 || y - d * .65 > h) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin);
      ctx.drawImage(cloud, -d / 2, -d / 2, d, d);
      ctx.restore();
    }

    ctx.translate(w * .5, 0);
    ctx.globalAlpha = smooth(0, .19, t) * (1 - smooth(1, 1.32, t));
    box(-w / 2, 0, w, h, gradient(ctx.createLinearGradient(0, 0, 0, h),
      ['#080c1d', '#211b29', '#5d3431', '#ff9256']));
    if (t < .95) {
      for (let i = 1; i < 76; i++) {
        const x = w * ((i * .618034) % 1 - .5);
        const y = h * ((i * i * .03317) % .77 + lift * .07);
        box(x, y, 1.2, 1.2 + 4 * lift, i % 3 ? '#ffcc9959' : '#fff4daac');
      }
      // Service tower and retracting arms, in launch-pad coordinates.
      ctx.save();
      ctx.translate(0, pad);
      ctx.scale(unit, unit);
      const steel = '#211c25';
      box(-w / unit / 2, 20, w / unit, h / unit, steel);
      box(-118, 0, 176, 23, steel);
      box(-107, -222, 6, 224, steel);
      box(-74, -222, 6, 224, steel);
      box(-93, -256, 2, 40, steel);
      box(-94, -257, 4, 4, '#ff8653');
      for (let j = 0; j < 6; j++) {
        box(-112, -222 + 37 * j, 49, 4, steel);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(-87, -202 + j * 37);
          ctx.rotate(side * .75);
          box(-24, -1, 48, 2, steel);
          ctx.restore();
        }
      }
      const arm = 50 * (1 - smooth(.08, .29, t));
      box(-70, -187, arm, 7, steel);
      box(-70, -103, arm - 10, 8, steel);
      ctx.restore();
    }

    // Expanding plume below the engines and the first wash over the pad.
    ctx.globalAlpha = heat;
    for (let i = 1; i <= 15; i++) {
      const y = engine + i * h * .063;
      const d = (.08 + i * .025) * h * fire;
      puff(Math.sin(i * 24) * d * .1, y, d, i * .35 + t);
    }
    if (engine > -h * .28) {
      ctx.save();
      ctx.translate(Math.sin(t * 207) * heat * 1.1, engine);
      ctx.scale(unit, unit);
      glow(0, 43, 265, '#ffeb9b', '#ff6e1650');
      const shape = (path, color) => {
        ctx.fillStyle = color;
        ctx.fill(new Path2D(path));
      };
      const metal = (r, colors) => gradient(ctx.createLinearGradient(-r, 0, r, 0), colors);
      const white = ['#b9b4b5', '#fffcef', '#f9f3e4', '#b3bac4', '#6b6b7e'];
      const orange = ['#bb4219', '#ffae4e', '#ff7823', '#c44815', '#74241c'];
      for (const side of [-1, 1, 0]) {
        ctx.save();
        ctx.translate(side * 24, side ? -1 : 0);
        const length = (side ? 114 : 205) * fire * (1 + .07 * Math.sin(166 * t + side * 2));
        ctx.scale(side ? .78 : 1.28, length / 100);
        shape('M-10 -3 Q-19 26 0 112 Q20 34 10 -3Z',
          gradient(ctx.createLinearGradient(0, 0, 0, 110), ['#fffcc6', '#ff9823', '#ff430000']));
        shape('M-8 -3 Q-9 10 0 74 Q9 10 8 -3Z', '#fff7cc');
        ctx.restore();
      }
      ctx.globalAlpha = smooth(0, .09, t);
      box(-13, -15, 26, 14, '#282732');
      box(-14, -5, 28, 4, '#7e6360');
      shape('M-18 -15V-193 Q-18 -229 0 -255 Q18 -229 18 -193V-15Z', metal(18, white));
      box(-18, -179, 36, 14, '#262431');
      box(-18, -160, 36, 136, metal(18, orange));
      box(-18, -24, 36, 9, metal(18, white));
      box(-18, -198, 36, 3, metal(18, orange));
      shape('M-7 -126L0 -144 7 -126 0 -132Z', '#fff8db');
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(25, 0);
        shape('M4 -54L22 -16V-8L4 -15Z', '#ce481f');
        box(-7, -15, 14, 12, '#2d2930');
        shape('M-9 -13V-117Q-8 -135 0 -149Q8 -135 9 -117V-13Z', metal(9, white));
        box(-9, -118, 18, 7, '#2c2832');
        box(-9, -32, 18, 12, metal(9, orange));
        box(-9, -98, 18, 2, '#787982');
        ctx.restore();
      }
      ctx.restore();
    }

    // Roll the banks of smoke outward and toward the camera, then carry
    // them off both sides of the incoming page. No random state across URLs.
    const roll = clamp((t - .11) / .87) ** 2.6;
    const spread = smooth(.1, .72, t);
    const columns = Math.ceil(w / h / .33) + 2;
    for (let layer = 0; layer < 4; layer++) {
      for (let i = 0; i < columns; i++) {
        const col = i - (columns - 1) / 2 + (layer % 2 ? .18 : -.18);
        const phase = 3.87 * i + layer * 13.62;
        const growth = smooth(.09 + layer * .048, .58 + layer * .11, t);
        const d = h * (.335 * growth + .46 * roll) * (1 + .14 * Math.sin(phase));
        const x = col * .33 * h * spread + Math.sign(col) * (w * .5 + h * .58) * clear;
        const y = h * (.938 - 1.12 * roll + layer * (.054 + .34 * roll)
          + .068 * Math.sin(phase + t * 3) - .28 * clear);
        ctx.globalAlpha = growth * (1 - smooth(1.05, 1.46, t));
        puff(x, y, d, .86 * Math.sin(phase) + Math.sign(col) * (.25 - t));
      }
    }
    ctx.globalAlpha = fire * (1 - smooth(.7, 1.34, t));
    glow(0, pad - .46 * h * roll, .58 * h, '#ffb24b8c', '#ff7a162e');
  }

  // A small, deliberately simplified dot atlas. Sample the coastlines only once,
  // then project the same points and the graticule onto the rotating hemisphere.
  let flightLand;
  function flightCoasts() {
    const outlines = [
      [-168,66,-158,71,-126,70,-110,72,-94,70,-78,76,-62,67,-78,60,-95,64,-92,53,-81,52,-76,62,-57,53,-66,45,-74,41,-81,31,-80,25,-87,30,-95,29,-98,21,-90,18,-87,21,-83,9,-78,8,-84,8,-94,15,-105,19,-116,30,-124,42,-124,50,-140,60,-151,60,-161,55],
      [-81,9,-71,12,-60,8,-51,4,-48,-1,-35,-6,-41,-18,-47,-25,-54,-27,-58,-37,-66,-54,-73,-53,-74,-27,-80,-10],
      [-73,79,-47,84,-17,79,-22,70,-43,59,-57,69,-55,76],
      [-17,15,-10,31,9,37,32,31,44,12,51,11,42,-4,34,-24,23,-35,14,-27,10,2,-10,5],
      [-9,37,-9,44,4,48,8,55,15,54,5,60,22,71,32,69,43,64,57,68,88,73,122,70,145,60,114,24,96,20,79,8,71,23,57,26,49,15,35,30,21,38,14,45,7,41],
      [-8,51,-4,58,1,53],[-25,65,-18,67,-14,64]
    ];
    const points = [];
    for (const shape of outlines) {
      for (let lat = -54; lat <= 84; lat += 2.5) {
        const cuts = [];
        for (let i = 0, j = shape.length - 2; i < shape.length; j = i, i += 2) {
          const a = shape[i + 1], b = shape[j + 1];
          if ((a > lat) !== (b > lat)) cuts.push(mix(shape[i], shape[j], (lat - a) / (b - a)));
        }
        cuts.sort((a, b) => a - b);
        for (let k = 0; k < cuts.length; k += 2) {
          for (let lon = Math.ceil(cuts[k] / 3) * 3; lon < cuts[k + 1]; lon += 3) points.push([lon, lat]);
        }
      }
    }
    return points;
  }

  function atlas(ctx, w, h, t) {
    if (t <= 0 || t >= 1.5) return;
    const enter = smooth(0, .56, t), dive = smooth(1, 1.5, t);
    const short = Math.min(w, h), edge = Math.hypot(w, h) / 2;
    const r = short * (.085 + .22 * enter) + edge * dive ** 3;
    ctx.translate(w / 2, h / 2);
    ctx.globalAlpha = smooth(0, .44, t);
    ctx.fillStyle = '#080f26';
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Radial star trails decelerate on approach, then stretch through the dive.
    ctx.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const a = i * 2.39996, x = Math.cos(a), y = Math.sin(a);
      const q = ((i * 79) % 151) / 151;
      const d = edge * q * (.2 + .88 * enter + 2.5 * dive);
      const len = 1 + d * (.46 * (1 - enter) + dive * .4);
      ctx.strokeStyle = ['#b5dbff6e', '#97cfffba', '#ffffff88'][i % 3];
      ctx.lineWidth = .65 + q;
      ctx.beginPath();
      ctx.moveTo(x * (d - len), y * (d - len));
      ctx.lineTo(x * d, y * d);
      ctx.stroke();
    }

    const glow = ctx.createRadialGradient(0, 0, .95 * r, 0, 0, r * 1.58);
    glow.addColorStop(0, '#58aeff88');
    glow.addColorStop(.22, '#3577ea45');
    glow.addColorStop(1, '#347aff00');
    ctx.fillStyle = glow;
    ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);

    ctx.rotate(-.39);
    const phase = 2.3 + 5.2 * smooth(0, 1.34, t);
    function orbit(start, end) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.48 * r, .44 * r, 0, start, end);
      ctx.strokeStyle = '#a6deffbb';
      ctx.lineWidth = 1.45;
      ctx.stroke();
      if (Math.sin(phase) * Math.sin((start + end) / 2) < 0) return;
      const x = 1.48 * r * Math.cos(phase), y = .44 * r * Math.sin(phase);
      const light = ctx.createRadialGradient(x, y, 0, x, y, 21);
      light.addColorStop(0, '#ffffff');
      light.addColorStop(.18, '#e6ffff');
      light.addColorStop(.35, '#76cfff99');
      light.addColorStop(1, '#49bbff00');
      ctx.fillStyle = light;
      ctx.fillRect(x - 21, y - 21, 42, 42);
    }
    orbit(Math.PI, TAU);
    const ocean = ctx.createRadialGradient(-r * .33, -r * .6, 0, 0, 0, r);
    ocean.addColorStop(0, '#225c9f');
    ocean.addColorStop(.92, '#021437');
    ocean.addColorStop(1, '#154c81');
    ctx.fillStyle = ocean;
    ctx.strokeStyle = '#a5e4ff';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();

    const rad = TAU / 360, center = mix(32, -98, smooth(.02, 1.14, t));
    function project(lon, lat) {
      const a = (lon - center) * rad, b = lat * rad;
      const y = Math.sin(b), z = Math.cos(b) * Math.cos(a);
      return [r * Math.cos(b) * Math.sin(a), r * (.5 * z - .866 * y), .5 * y + .866 * z];
    }
    ctx.beginPath();
    for (let i = -180; i < 180; i += 15) {
      for (const parallel of [false, true]) {
        if (parallel && Math.abs(i) >= 90) continue;
        let pen = false;
        const max = parallel ? 180 : 90;
        for (let j = -max; j <= max; j += 5) {
          const [x, y, z] = parallel ? project(j, i) : project(i, j);
          if (z > 0) pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          pen = z > 0;
        }
      }
    }
    ctx.lineWidth = .7;
    ctx.strokeStyle = '#74c7ff62';
    ctx.stroke();
    ctx.fillStyle = '#a5e6ff';
    ctx.beginPath();
    for (const [lon, lat] of (flightLand ??= flightCoasts())) {
      const [x, y, z] = project(lon, lat);
      if (z <= 0) continue;
      const size = r * (.003 + .008 * z);
      ctx.moveTo(x + size, y);
      ctx.arc(x, y, size, 0, TAU);
    }
    ctx.fill();
    orbit(0, Math.PI);

    // Open a window through the globe onto the atlas.
    if (dive) {
      const radius = 1.32 * edge * dive;
      const mask = ctx.createRadialGradient(0, 0, radius * .78, 0, 0, radius);
      mask.addColorStop(0, '#000');
      mask.addColorStop(1, '#0000');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = mask;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
  }

  // The same airframe forms both the flying model and its drafting view.
  function flightPlane(ctx, ink, t) {
    const outline = ink ? '#a6efff' : '#183342';
    function part(path, color, stroke = outline, width = 1) {
      const shape = new Path2D(path);
      if (!ink && color) {
        ctx.fillStyle = color;
        ctx.fill(shape);
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = ink ? outline : stroke;
      ctx.stroke(shape);
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      part('M0 -46L104 -32Q118 -30 119 -19L119 3Q119 9 108 10L0 13Z', '#f2faff');
      part('M92 -33L104 -32Q118 -30 119 -19L119 3Q119 9 108 10L92 10Z', '#ff783c');
      part('M78 -35L87 -34V10H78Z', '#0a516c');
      part('M14 -37L75 -29M15 0H112M54 1V10', null, '#607b8a', .8);
      part('M0 59L44 74Q49 76 49 88H0Z', '#f4fbff');
      part('M32 70L44 74Q49 76 49 88H32Z', '#ff783c');
      part('M6 81H44', null, '#537b91', .75);
      ctx.restore();
    }
    part('M-9 -78Q0 -88 9 -78L13 -36L11 2L4 93Q0 100 -4 93L-11 2L-13 -36Z', '#dceef5');
    part('M-10 -69L0 -66L10 -69L9 -78Q0 -88 -9 -78Z', '#ff783c');
    part('M-8 -38Q0 -53 8 -38L8 -13Q0 8 -8 -13Z', '#083756');
    part('M-6 -36L-5 -21M-8 -29H8', null, '#87ceeb', 1.45);
    part('M0 36L3 77L0 91L-3 77Z', '#ff783c');
    ctx.save();
    ctx.translate(0, -84);
    ctx.rotate(ink ? 0 : t * 62);
    part('M-38 -1Q-18 -5 0 -1L38 -1Q18 5 0 1L-38 1Z', '#344f5d');
    ctx.restore();
    part('M-5 -81L0 -92L5 -81Z', '#fdfdff');
  }

  function aviation(ctx, w, h, t) {
    if (t <= 0 || t >= 1.5) return;
    const short = Math.min(w, h), scale = short / 520;
    const angle = -Math.atan2(h * .52, w);
    const extent = (w * Math.cos(angle) - h * Math.sin(angle)) / 2;
    const edge = Math.hypot(w, h);
    const x = mix(-extent - 110 * scale, extent + 245 * scale, clamp(t / .96));
    const nose = x - 52 * scale;
    const tail = mix(-extent - 8, extent + 8, smooth(1, 1.5, t));
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    ctx.save();

    // The curved leading edge follows the airplane. After navigation the sheet
    // keeps sliding in the same direction, uncovering the photography.
    ctx.beginPath();
    ctx.moveTo(tail, -edge);
    ctx.lineTo(nose - 152 * scale, -edge);
    ctx.quadraticCurveTo(nose + 152 * scale, 0, nose - 152 * scale, edge);
    ctx.lineTo(tail, edge);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#082837';
    ctx.fillRect(-edge, -edge, 2 * edge, 2 * edge);
    ctx.strokeStyle = '#9ce9ff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.rotate(-angle);
    const grid = Math.max(16, Math.round(short / 27));
    for (const major of [false, true]) {
      ctx.beginPath();
      for (let i = -Math.ceil(edge / grid); i <= edge / grid; i++) {
        if ((i % 5 === 0) !== major) continue;
        ctx.moveTo(i * grid, -h / 2);
        ctx.lineTo(i * grid, h / 2);
        ctx.moveTo(-w / 2, i * grid);
        ctx.lineTo(w / 2, i * grid);
      }
      ctx.strokeStyle = major ? '#90e9ff38' : '#90e9ff16';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Construction circles, alignment guides, dimension bars and registration ticks.
    ctx.scale(short / 356, short / 356);
    ctx.strokeStyle = '#87dfffa8';
    ctx.lineWidth = .65;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 138, 0, TAU);
    ctx.moveTo(-175, 0);
    ctx.lineTo(175, 0);
    ctx.moveTo(0, -158);
    ctx.lineTo(0, 158);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.stroke(new Path2D('M-119 -53V-124M119 -53V-124M-124 -118H124 M-124 -113L-114 -123M114 -113L124 -123 M132 -91H155M132 95H155M150 -94V99M146 -87L154 -95M146 99L154 91'));
    ctx.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = i * TAU / 72, length = i % 3 ? 141 : 145;
      ctx.moveTo(Math.cos(a) * 138, Math.sin(a) * 138);
      ctx.lineTo(Math.cos(a) * length, Math.sin(a) * length);
    }
    ctx.stroke();
    flightPlane(ctx, true, t);
    ctx.restore();

    if (t >= .96) return;
    ctx.translate(x, 0);
    ctx.scale(scale, scale);
    const streak = ctx.createLinearGradient(-380, 0, 0, 0);
    streak.addColorStop(0, '#9ce9ff00');
    streak.addColorStop(1, '#efffff');
    ctx.strokeStyle = streak;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(-380, 129 * side);
      ctx.lineTo(0, 116 * side);
    }
    ctx.stroke();
    ctx.rotate(Math.PI / 2);
    flightPlane(ctx, false, t);
  }

  function mechGradient(ctx, x, y, colors) {
    const g = ctx.createLinearGradient(-x, -y, x, y);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  // Two traveling gearboxes. The half-tooth offset keeps the wheels in mesh.
  function vex(ctx, w, h, t) {
    if (t <= 0 || t >= 1.5) return;
    const r = Math.min(w / 5.2, h / 4.8);
    const gap = (w / 2 + r * .31) * (1 - smooth(0, .82, t) + smooth(1.02, 1.5, t));
    const teeth = 18, pitch = TAU / teeth;
    const disc = (x, y, size, color) => {
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
    };
    ctx.translate(w / 2, h / 2);
    ctx.scale(r, r);
    const W = w / (2 * r) + 1, H = h / (2 * r) + 1;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(gap * dir / r, 0);
      ctx.scale(dir, 1);
      ctx.fillStyle = mechGradient(ctx, 0, H, ['#101014', '#343239', '#18171c', '#323036', '#101014']);
      ctx.fillRect(-.015, -H, W, H * 2);
      ctx.fillStyle = '#100e13';
      ctx.fillRect(0, -H, .07, H * 2);
      ctx.fillStyle = '#ff6558';
      ctx.fillRect(.07, -H, .025, H * 2);
      // Recessed perforated rails with red position lights.
      for (const row of [-1, 1]) {
        ctx.save();
        ctx.translate(0, row * 1.58);
        ctx.fillStyle = '#5c5861';
        ctx.fillRect(.17, -.20, W, .43);
        ctx.fillStyle = '#16151b';
        ctx.fillRect(.17, -.20, W, .41);
        for (let i = 0; i * .33 < W; i++) {
          const x = i * .33 + .29;
          ctx.fillStyle = '#07080d';
          ctx.fillRect(x, -.08, .16, .16);
          if (t > .58 + i * .042 && t < 1.2) {
            ctx.fillStyle = '#ff5f51';
            ctx.fillRect(x + .015, -.065, .13, .13);
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
    for (const [radius, color] of [[1.28, '#49474e'], [1.26, '#111116'], [1.17, '#08070a']]) {
      for (const dir of [-1, 1]) disc((1 + gap / r) * dir, 0, radius, color);
    }
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate((1 + gap / r) * dir, 0);
      const steel = mechGradient(ctx, .35, 1,
        dir < 0 ? ['#ff9781', '#ff5047', '#bc2725', '#ff6451'] :
          ['#fcf8ec', '#a8a8b2', '#6d6d7c', '#c6c5cf']);
      ctx.rotate(dir * (t - 1) * 2.6 + (dir > 0 ? pitch / 2 : 0));
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        for (const d of [-.29, -.15, .15, .29]) {
          const a = (i + d) * pitch, len = Math.abs(d) < .2 ? 1.09 : .89;
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        }
      }
      ctx.closePath();
      ctx.fillStyle = steel;
      ctx.fill();
      ctx.lineWidth = .014;
      ctx.strokeStyle = '#fff8';
      ctx.stroke();
      disc(0, 0, .804, '#160e173d');
      disc(0, 0, .78, steel);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(TAU / 8);
        disc(0, .566, .159, '#fff6');
        disc(0, .557, .155, '#0b0b10');
        disc(0, .557, .133, '#17171e');
      }
      disc(0, 0, .34, '#1c1920');
      disc(0, 0, .298, '#c8c7cc');
      disc(0, 0, .238, '#45444e');
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(.14 * Math.cos(i * TAU / 6), .14 * Math.sin(i * TAU / 6));
      ctx.fillStyle = '#0c0b10';
      ctx.fill();
      ctx.restore();
    }
  }

  // Paint the voxel field back to front so each new block lands over its neighbors.
  function blocks(ctx, w, h, t) {
    if (t <= 0 || t >= 1.5) return;
    const a = Math.max(w / 16, h / 13), b = a * .54;
    const colors = [
      ['#55319a', '#361d6a', '#231243'], ['#8349de', '#5332a0', '#381c70'],
      ['#ae78ff', '#7544dd', '#492792'], ['#fa82d7', '#cb43af', '#882681'],
      ['#ffbbdf', '#ff7dc6', '#bc3e9c']
    ];
    // Seal subpixel seams only while the field is fully assembled.
    ctx.globalAlpha = smooth(.74, .94, t) * (1 - smooth(1, 1.16, t));
    ctx.fillStyle = '#210e3a';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const face = (color, x0, y0, x1, y1, x2, y2, x3, y3) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
      ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    };
    for (let row = -1; row * b < h + 3 * a; row++) {
      for (let x = (row & 1) * a; x < w + a; x += 2 * a) {
        const col = x / a, cy = row * b;
        const noise = Math.sin(col * 56.75 + row * 13.93);
        const delay = clamp(x / w * .48 + cy / h * .52 + noise * .07) * .54;
        const drop = smooth(delay, delay + .35, t);
        const exit = smooth(1 + .45 * delay, 1.25 + .45 * delay, t);
        const scale = drop * (1 - exit);
        if (!scale) continue;
        const ripple = Math.sin(col * .71 + row * .41) + .72 * Math.cos(row * .81 - col * .4);
        const level = Math.round(2 + ripple + noise * .23);
        const [top, left, right] = colors[level];
        const y = cy + a * (3.1 * (drop + exit - 1) - .19 * level);
        const s = a * scale, d = b * scale;
        face(left, x - s, y, x, y + d, x, y + d + s, x - s, y + s);
        face(right, x + s, y, x, y + d, x, y + d + s, x + s, y + s);
        face(top, x - s, y, x, y - d, x + s, y, x, y + d);
        ctx.strokeStyle = '#ffedff5e';
        ctx.lineWidth = .02 * s;
        ctx.beginPath();
        ctx.moveTo(x - s, y); ctx.lineTo(x, y + d); ctx.lineTo(x + s, y);
        ctx.stroke();
      }
    }
  }

  // A ledger rolls up behind rising columns. The final coin on each stack spins into place.
  function finance(ctx, w, h, t) {
    if (t <= 0 || t >= 1.5) return;
    const count = Math.max(3, Math.min(9, Math.round(w / h * 4.5)));
    const step = w / count, r = Math.min(step * .46, h * .22);
    const paper = h * (1 - smooth(.06, .84, t) - smooth(1, 1.42, t));
    ctx.fillStyle = '#faf4e3';
    ctx.fillRect(0, paper, w, h);
    ctx.fillStyle = '#17544020';
    for (let y = paper; y < paper + h; y += 32) ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = '#175440';
    ctx.fillRect(0, paper, w, 5);
    // Trace a chart across the page just ahead of the falling coins.
    ctx.save();
    ctx.translate(0, paper);
    ctx.beginPath();
    ctx.rect(0, 0, w * smooth(.55, .94, t), h);
    ctx.clip();
    ctx.lineWidth = Math.min(w, h) * .012;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = '#175440';
    ctx.beginPath();
    ctx.moveTo(.08 * w, .47 * h);
    ctx.lineTo(.31 * w, .28 * h);
    ctx.lineTo(.45 * w, .35 * h);
    ctx.lineTo(.66 * w, .16 * h);
    ctx.lineTo(.74 * w, .21 * h);
    ctx.lineTo(.92 * w, .075 * h);
    ctx.stroke();
    ctx.translate(.92 * w, .075 * h);
    ctx.rotate(Math.atan2(-.135 * h, .18 * w));
    const arrow = ctx.lineWidth * 3.6;
    ctx.beginPath();
    ctx.moveTo(-arrow, -arrow); ctx.lineTo(0, 0); ctx.lineTo(-arrow, arrow);
    ctx.stroke();
    ctx.restore();

    const gold = mechGradient(ctx, r, 0, ['#bd7515', '#ffda65', '#fff2a4', '#ffc541', '#d18513', '#ffcc48']);
    const coin = (x, y, squash) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(r, r * squash);
      const ring = (size, color) => {
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.fillStyle = color;
        ctx.fill();
      };
      ring(1, '#a76311'); ring(.966, '#ffe994'); ring(.84, '#c48014'); ring(.795, '#ffcd55');
      ctx.strokeStyle = '#a96313'; ctx.lineWidth = .1; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(.24, -.31);
      ctx.bezierCurveTo(-.27, -.65, -.52, -.04, 0, 0);
      ctx.bezierCurveTo(.52, .04, .27, .65, -.24, .31);
      ctx.moveTo(0, -.52); ctx.lineTo(0, .52);
      ctx.stroke();
      ctx.restore();
    };

    for (let i = 0; i < count; i++) {
      const x = step * (i + .5), f = i / (count - 1);
      const delay = f * .31;
      const rise = smooth(delay, delay + .54, t);
      const fall = smooth(1 + (1 - f) * .13, 1.36 + (1 - f) * .13, t);
      const height = h * (.24 + .43 * f + .055 * Math.sin(i * 2.3));
      const y = h + .5 * r - (height + .5 * r) * rise + fall * (height + 2 * r);
      if (y < h + .3 * r) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = gold;
        ctx.fillRect(-r, 0, r * 2, h);
        ctx.lineWidth = Math.max(1, r * .022);
        ctx.strokeStyle = '#ab690e';
        ctx.beginPath();
        for (let row = 0; row < h - y; row += .285 * r) {
          ctx.moveTo(r, row);
          ctx.ellipse(0, row, r, .31 * r, 0, 0, Math.PI);
        }
        ctx.stroke();
        ctx.restore();
        coin(x, y, .31);
      }
      const spin = smooth(.19 + delay, .65 + delay, t);
      if (spin > 0 && spin < 1) {
        const py = mix(-r, y, spin * spin);
        coin(x, py, .31 + .68 * Math.abs(Math.sin(spin * Math.PI * 2)));
      }
    }
  }

  // Overlapping rings of petals unfurl, then peel away from the center.
  function bloom(ctx, w, h, t) {
    const radius = Math.hypot(w, h) * .53;
    ctx.translate(w / 2, h / 2);
    const petals = ['#17453d', '#267456', '#50a37c', '#93d7a6', '#d3efb9', '#ffedaa'];
    petals.forEach((color, layer) => {
      const grow = smooth(.03 + layer * .07, .84 + layer * .03, t);
      const open = smooth(1 + (5-layer) * .036, 1.32 + (5-layer) * .036, t);
      if (grow <= 0 || open >= 1) return;
      const length = radius * (1.19 - layer * .206) * grow;
      ctx.save();
      ctx.rotate(layer * .36 + grow * .41 + open * .3);
      ctx.lineWidth = 1;
      const shade = ctx.createLinearGradient(0, 0, 0, -length);
      shade.addColorStop(0, petals[Math.max(0,layer - 1)]);
      shade.addColorStop(1, color);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        ctx.save();
        ctx.translate(0, -open * radius);
        ctx.fillStyle = shade;
        ctx.strokeStyle = '#f5ffdd80';
        ctx.beginPath();
        ctx.ellipse(0, -length * .46, length * .31, length * .54, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(length * .17, -length * .6, 0, -length * .94);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    });
    const seed = Math.min(w,h) * .048 * smooth(.02,.26,t) * (1 - smooth(1,1.18,t));
    ctx.beginPath();
    ctx.arc(0, 0, seed, 0, TAU);
    ctx.fillStyle = '#ffd16a';
    ctx.fill();
  }

  // A focusing lens closes in from the perimeter. A pulse travels back out.
  function focus(ctx, w, h, t) {
    const size = Math.hypot(w, h) * .51;
    const iris = size * (1 - smooth(0, .81, t) + smooth(1.02, 1.5, t));
    ctx.translate(w / 2, h / 2);
    const fill = ctx.createRadialGradient(0, 0, iris, 0, 0, iris + size);
    fill.addColorStop(0, '#dccbff');
    fill.addColorStop(.025, '#9169da');
    fill.addColorStop(.13, '#46327b');
    fill.addColorStop(.6, '#1b1532');
    fill.addColorStop(1, '#0d0c22');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, size + 3, 0, TAU);
    ctx.arc(0, 0, iris, 0, TAU, true);
    ctx.fill();
    for (let i = 0; i < 17; i++) {
      const r = iris + size * (i / 17) ** 1.7;
      ctx.strokeStyle = i % 4 ? '#ceb2ff55' : '#fdf5ffbb';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    ctx.rotate(t * .6);
    ctx.strokeStyle = '#fffd';
    for (let i = 0; i < 60; i++) {
      ctx.rotate(TAU / 60);
      ctx.beginPath();
      ctx.moveTo(0, iris + size * .075);
      ctx.lineTo(0, iris + size * (i % 5 ? .081 : .096));
      ctx.stroke();
    }
    const pulse = Math.min(w,h) * .095 * smooth(.64,.95,t) * (1 - smooth(1,1.19,t));
    if (pulse > 0) {
      ctx.fillStyle = '#fff6ff';
      ctx.beginPath();
      ctx.moveTo(0, -pulse);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(TAU / 4);
        ctx.quadraticCurveTo(0, 0, 0, -pulse);
      }
      ctx.fill();
    }
  }

  const scenes = {
    'rocket-flight-lab': [rocket, 1370],
    'model-aviation': [aviation, 1040],
    'space-academy-atlas': [atlas, 1080],
    'vex-robotics': [vex, 980],
    'roblox-projects': [blocks, 940],
    'financial-literacy': [finance, 1050],
    mindbloom: [bloom, 1000],
    'focus-coach': [focus, 890]
  };
  // Stills from the animated scenes double as the project's cover art.
  const stills = {
    'space-academy-atlas': .78, 'rocket-flight-lab': .47, 'vex-robotics': .88,
    'model-aviation': .98, mindbloom: .65, 'focus-coach': .89,
    'financial-literacy': .95, 'roblox-projects': .86
  };
  function renderPoster(canvas) {
    const key = canvas.closest('[data-key]').dataset.key;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = 620, h = 284;
    canvas.width = w * 2;
    canvas.height = h * 2;
    ctx.scale(2, 2);
    scenes[key][0](ctx, w, h, stills[key]);
  }
  const posters = document.querySelectorAll('.poster canvas');
  if (posters.length && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        renderPoster(entry.target);
      }
    }, { rootMargin: '420px' });
    posters.forEach(canvas => observer.observe(canvas));
  } else posters.forEach(renderPoster);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'portfolio:scene';
  let cover, frame, prefetch, resetTimer;

  function clearCover() {
    cancelAnimationFrame(frame);
    clearTimeout(resetTimer);
    cover?.remove();
    prefetch?.remove();
    document.body.classList.remove('arriving');
    cover = prefetch = null;
  }
  window.addEventListener('pagehide', clearCover);

  // The two documents paint the same frame at t=1. No page data or screenshots
  // are stored, and normal links still work if canvas or storage is unavailable.
  function play(key, arriving, done) {
    const [draw, duration] = scenes[key];
    cover = document.createElement('canvas');
    cover.className = 'project-cover';
    cover.setAttribute('aria-hidden', 'true');
    cover.dataset.scene = key;
    const ctx = cover.getContext('2d');
    if (!ctx) return done();
    document.body.append(cover);
    const w = innerWidth, h = innerHeight;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (w*h)));
    cover.width = Math.round(w * scale);
    cover.height = Math.round(h * scale);
    ctx.scale(scale, scale);
    const start = performance.now();
    const end = arriving ? 1.5 : 1;
    function tick(now) {
      const t = Math.min(end, (arriving ? 1 : 0) + Math.max(0, now - start) / duration);
      if (reduced.matches || (arriving && t === end)) return done();
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      try {
        draw(ctx, w, h, t);
      } catch (error) {
        console.error(error);
        return done();
      } finally {
        ctx.restore();
      }
      if (t === end) done();
      else frame = requestAnimationFrame(tick);
    }
    tick(start);
  }

  const hero = document.querySelector('.case-top');
  const id = document.body.dataset.theme;
  if (hero && Object.hasOwn(art, id)) {
    hero.insertAdjacentHTML('beforeend', mark(id));
    let from;
    try {
      from = JSON.parse(sessionStorage.getItem(storageKey));
      sessionStorage.removeItem(storageKey);
    } catch { /* Storage is optional. */ }
    if (from?.id === id && Date.now() - from.time < 8000 && !reduced.matches) {
      document.body.classList.add('arriving');
      play(id, true, clearCover);
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="/projects/"]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.target || link.hasAttribute('download') ||
        reduced.matches || !window.CanvasRenderingContext2D) return;
    const key = link.pathname.split('/')[2];
    if (!Object.hasOwn(scenes, key)) return;
    event.preventDefault();
    if (cover) {
      if (!document.body.classList.contains('arriving')) return;
      clearCover();
    }

    // Start fetching immediately, while the outgoing scene plays.
    prefetch = document.createElement('link');
    prefetch.rel = 'prefetch';
    prefetch.href = link.href;
    document.head.append(prefetch);
    play(key, false, () => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ id: key, time: Date.now() }));
      } catch { /* A normal navigation still works. */ }
      location.assign(link.href);
      resetTimer = setTimeout(clearCover, 8000);
    });
  });
})();
