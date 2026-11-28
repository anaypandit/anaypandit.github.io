/* Exterior display mesh in normalized drawing units. */
'use strict';
function createVehicleInspector(canvas) {
  const ctx = canvas.getContext('2d');
  const slices = 48;
  const mesh = [];
  const white = [218, 217, 207],
    orange = [217, 100, 51],
    black = [49, 55, 59],
    alloy = [145, 149, 148];
  const profile = [
    [0.016, 0.012, black],
    [0.027, 0.02, alloy],
    [0.039, 0.024, black],
    [0.06, 0.024, white],
    [0.289, 0.024, black],
    [0.295, 0.024, alloy],
    [0.3, 0.024, white],
    [0.458, 0.024, orange],
    [0.526, 0.024, white],
    [0.735, 0.024, black],
    [0.742, 0.024, white],
    [0.754, 0.024, black],
    [0.763, 0.024, orange],
    [0.84, 0.019, orange],
    [0.91, 0.011, orange],
    [1, 0.0002, orange],
  ];
  function ringPoint(height, radius, index) {
    const angle = (2 * Math.PI * index) / slices;
    return [radius * Math.cos(angle), height - 0.5, radius * Math.sin(angle)];
  }
  function addFace(points, color, light) {
    const shade = color.map((v) => Math.round(Math.min(255, v * light)));
    mesh.push({ points, color: 'rgb(' + shade.join(',') + ')' });
  }
  for (let row = 0; row < profile.length - 1; row++) {
    const [low, radius, color] = profile[row],
      [high, topRadius] = profile[row + 1];
    for (let i = 0; i < slices; i++) {
      const normal = (2 * Math.PI * (i + 0.5)) / slices;
      const light =
        0.56 +
        0.49 * Math.max(0, Math.cos(normal - 0.85)) +
        0.17 * Math.pow(Math.max(0, Math.cos(normal - 0.18)), 10);
      addFace(
        [
          ringPoint(low, radius, i),
          ringPoint(low, radius, i + 1),
          ringPoint(high, topRadius, i + 1),
          ringPoint(high, topRadius, i),
        ],
        color,
        light,
      );
    }
  }
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + 0.25;
    const shape = [
      [0.022, 0.157],
      [0.074, 0.052],
      [0.074, 0.002],
      [0.025, 0.029],
    ];
    const side = (offset) =>
      shape.map(([r, h]) => [
        r * Math.cos(angle) - offset * Math.sin(angle),
        h - 0.5,
        r * Math.sin(angle) + offset * Math.cos(angle),
      ]);
    const left = side(-0.0018),
      right = side(0.0018);
    addFace(left, black, 0.87);
    addFace(right, black, 1.15);
    shape.forEach((_, j) => {
      const k = (j + 1) % shape.length;
      addFace([left[j], left[k], right[k], right[j]], alloy, 0.75);
    });
  }
  // A short set of contrasting paint marks lets the eye follow rotation.
  for (let i = 0; i < 5; i++) {
    const h = 0.642 + i * 0.006,
      index = 10;
    addFace(
      [
        ringPoint(h, 0.0242, index),
        ringPoint(h, 0.0242, index + 3),
        ringPoint(h + 0.002, 0.0242, index + 3),
        ringPoint(h + 0.002, 0.0242, index),
      ],
      black,
      1,
    );
  }
  let yaw = 0.48,
    pitch = 0.08,
    zoom = 1,
    active = false,
    drag = null;
  const limit = (value, min, max) => Math.max(min, Math.min(max, value));
  function draw() {
    if (!active || !ctx) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const size = h * 0.81 * zoom,
      cx = w * 0.53,
      cy = h * 0.51,
      sy = Math.sin(yaw),
      co = Math.cos(yaw),
      sp = Math.sin(pitch),
      cp = Math.cos(pitch);
    function project([x, y, z]) {
      const side = x * co - z * sy,
        depth = x * sy + z * co;
      return [cx + size * side, cy - size * (y * cp - depth * sp), y * sp + depth * cp];
    }
    function line(a, b) {
      const p = project(a),
        q = project(b);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(151,180,194,.14)';
    ctx.lineWidth = 0.7;
    for (let i = -10; i <= 10; i++) {
      const k = i * 0.09;
      line([k, -0.505, -0.9], [k, -0.505, 0.9]);
      line([-0.9, -0.505, k], [0.9, -0.505, k]);
    }
    ctx.restore();
    const faces = mesh
      .map((face) => {
        const vertices = face.points.map(project);
        return {
          vertices,
          color: face.color,
          depth: vertices.reduce((sum, p) => sum + p[2], 0) / vertices.length,
        };
      })
      .sort((a, b) => a.depth - b.depth);
    for (const face of faces) {
      ctx.beginPath();
      face.vertices.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = face.color;
      ctx.lineWidth = 0.6;
      ctx.fill();
      ctx.stroke();
    }
  }
  function reset() {
    yaw = 0.48;
    pitch = 0.08;
    zoom = 1;
    draw();
  }
  function changeZoom(delta) {
    zoom = limit(zoom + delta, 0.65, 1.55);
    draw();
  }
  function orbit(dx, dy) {
    yaw += dx;
    pitch = limit(pitch + dy, -0.75, 0.75);
    draw();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    orbit((e.clientX - drag.x) * 0.014, (e.clientY - drag.y) * 0.008);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  canvas.addEventListener('lostpointercapture', () => {
    drag = null;
  });
  canvas.addEventListener('keydown', (e) => {
    const actions = {
      ArrowLeft: () => orbit(-0.16, 0),
      ArrowRight: () => orbit(0.16, 0),
      ArrowUp: () => orbit(0, 0.1),
      ArrowDown: () => orbit(0, -0.1),
      '+': () => changeZoom(0.12),
      '=': () => changeZoom(0.12),
      '-': () => changeZoom(-0.12),
      Home: reset,
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  });
  new ResizeObserver(draw).observe(canvas);
  return {
    setActive(value) {
      active = value;
      draw();
    },
    reset,
    changeZoom,
  };
}
