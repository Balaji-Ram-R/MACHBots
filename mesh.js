// The same viewport coordinates drive the light, mesh and two hero layers.
// Keep a little extra mesh beyond each edge for parallax.
const margin = 22;
export function createMesh(canvas) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return { setMotion() {} };
  const hero = document.querySelector('.robot-hero');
  const dial = hero?.querySelector('.horizon-ring-inner');
  const poster = hero?.querySelector('.robot-poster');
  const nodes = [];
  const links = [];
  const lines = ['#838df83b', '#7faaf25c', '#869eff80', '#69cfffad', '#8aeaffdf'];
  const lights = ['#95bfff95', '#bacfff', '#77dfff', '#c1f7ff', '#ffffff'];
  let width, height, radius, spacing, scale;
  let active = false, reduced = false, frame = 0;
  let target = null, current = null, previous = null;

  function layout() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    // Cap fill cost on dense phones and large external displays.
    scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(3300000 / (width * height)));
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    radius = Math.min(230, Math.max(145, width * .18));
    spacing = Math.max(43, Math.min(74, width / 22), Math.sqrt(width * height / 950));
    nodes.length = links.length = 0;
    const columns = Math.ceil(width / spacing) + 5;
    const rows = Math.ceil(height / (spacing * .78)) + 6;
    // Offset alternate rows and bend both axes to make a continuous wire surface.
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const u = col - 2 + (row % 2) * .5;
        const v = (row - 3) * .78;
        const crest = Math.sin(u * .49 + v * .54);
        const x = spacing * (u + .34 * Math.cos(.55 * v) + .15 * Math.sin(u * .8 + v));
        const y = spacing * (v + .58 * crest + .31 * Math.sin(u * .85 - v * .46));
        const n = { x, y, px: x, py: y, level: 0, star: (col * 7 + row * 3) % 11 === 0 };
        const index = nodes.length;
        if (col) links.push([nodes[index - 1], n]);
        if (row) {
          links.push([nodes[index - columns], n]);
          const offset = row % 2 ? 1 : -1;
          if (col + offset >= 0 && col + offset < columns) {
            links.push([nodes[index - columns + offset], n]);
          }
        }
        nodes.push(n);
      }
    }
    previous = null;
    draw(null, true);
    if (target) requestDraw();
  }

  function draw(point, full = false) {
    // Include the old light and a full ring of adjacent triangles in the repaint.
    const pad = radius + spacing * 2;
    const a = previous || point;
    const b = point || previous;
    if (!full && !a) return;
    const left = full ? 0 : Math.floor((Math.min(a.x, b.x) - pad) * scale) / scale;
    const top = full ? 0 : Math.floor((Math.min(a.y, b.y) - pad) * scale) / scale;
    const right = full ? canvas.width / scale : Math.ceil((Math.max(a.x, b.x) + pad) * scale) / scale;
    const bottom = full ? canvas.height / scale : Math.ceil((Math.max(a.y, b.y) + pad) * scale) / scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    ctx.clearRect(left, top, right - left, bottom - top);

    if (point) {
      const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
      glow.addColorStop(0, '#43deff60');
      glow.addColorStop(.48, '#556bff38');
      glow.addColorStop(1, '#876bff00');
      ctx.fillStyle = glow;
      ctx.fillRect(left, top, right - left, bottom - top);
    }
    for (const n of nodes) {
      const dx = point ? n.x - point.x : 0;
      const dy = point ? n.y - point.y : 0;
      const influence = point ? Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius)) ** 2 : 0;
      const push = reduced ? 0 : .55 * influence;
      n.px = n.x + dx * push;
      n.py = n.y + dy * push;
      n.level = Math.round(influence * 4);
    }

    // Batch all segments of a given brightness into one stroke.
    for (let i = 0; i < lines.length; i++) {
      ctx.beginPath();
      for (const [p, q] of links) {
        if (Math.max(p.level, q.level) !== i) continue;
        if ((p.px < left && q.px < left) || (p.px > right && q.px > right) ||
            (p.py < top && q.py < top) || (p.py > bottom && q.py > bottom)) continue;
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(q.px, q.py);
      }
      ctx.lineWidth = .8 + i * .14;
      ctx.strokeStyle = lines[i];
      ctx.stroke();
    }
    for (const n of nodes) {
      if (n.px < left - 5 || n.px > right + 5 || n.py < top - 5 || n.py > bottom + 5) continue;
      ctx.fillStyle = lights[n.level || (n.star ? 1 : 0)];
      ctx.beginPath();
      ctx.arc(n.px, n.py, (n.star ? 2.1 : 1.2) + n.level * .42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    previous = point;
  }

  function render() {
    frame = 0;
    if (!width || !height) return;
    if (!target || !current || reduced) current = target && { ...target };
    if (current) {
      const dx = target.x - current.x, dy = target.y - current.y;
      if (Math.abs(dx) + Math.abs(dy) > .6) {
        current.x += dx * .24;
        current.y += dy * .24;
        requestDraw();
      } else current = { ...target };
    }
    const x = current && !reduced ? current.x / (width - margin * 2) - .5 : 0;
    const y = current && !reduced ? current.y / (height - margin * 2) - .5 : 0;
    canvas.style.translate = (x * 34) + 'px ' + (y * 30) + 'px';
    if (dial && poster) {
      dial.style.translate = (-x * 32) + 'px ' + (-y * 28) + 'px';
      poster.style.translate = (x * 29) + 'px ' + (y * 16) + 'px';
    }
    draw(current && { x: current.x + margin - x * 34, y: current.y + margin - y * 30 });
  }
  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function move(e) {
    if (!active || !e.isPrimary) return;
    target = { x: e.clientX, y: e.clientY };
    requestDraw();
  }
  function reset() {
    target = null;
    if (current) requestDraw();
  }

  canvas.style.inset = -margin + 'px';
  canvas.style.width = canvas.style.height = 'calc(100% + ' + (2 * margin) + 'px)';
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(canvas);
  else {
    layout();
    window.addEventListener('resize', layout);
  }
  // Capture across cards, navigation and the WebGL canvas without taking over scrolling.
  window.addEventListener('pointermove', move, { capture: true, passive: true });
  window.addEventListener('pointerdown', move, { capture: true, passive: true });
  window.addEventListener('pointerup', e => { if (e.pointerType === 'touch') reset(); });
  window.addEventListener('pointercancel', reset);
  document.documentElement.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  return {
    setMotion(running, gentle) {
      active = running;
      reduced = gentle;
      if (!active) reset();
      else if (current) requestDraw();
    }
  };
}
