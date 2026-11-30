// render.js — draws the sandbox on a 2D canvas: sky, ground, bodies,
// springs, ropes, fans, particles and the goal line. Pure drawing, no physics.
export function drawWorld(ctx, world, view) {
  const { width, height } = world;
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.55, '#1e3a5f');
  sky.addColorStop(1, '#3b2f4e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Stars in the sky.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 40; i++) {
    const sx = (i * 173) % width, sy = (i * 97) % 260;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Moon.
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(width - 120, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fcd34d';
  ctx.beginPath();
  ctx.arc(width - 132, 80, 7, 0, Math.PI * 2);
  ctx.arc(width - 108, 100, 5, 0, Math.PI * 2);
  ctx.fill();

  // Ground.
  const floor = world.bounds.floor;
  ctx.fillStyle = '#3f6212';
  ctx.fillRect(0, floor, width, height - floor);
  ctx.fillStyle = '#65a30d';
  ctx.fillRect(0, floor, width, 8);
  // Grass tufts.
  ctx.strokeStyle = '#4d7c0f';
  ctx.lineWidth = 2;
  for (let x = 12; x < width; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, floor + 2);
    ctx.lineTo(x + 4, floor - 8);
    ctx.lineTo(x + 8, floor + 2);
    ctx.stroke();
  }

  // Goal line for the "stack five high" goal.
  const lineY = floor - 5 * 64 - 40;
  ctx.strokeStyle = 'rgba(56,189,248,0.65)';
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, lineY);
  ctx.lineTo(width, lineY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(56,189,248,0.9)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('STACK LINE — 5 boxes above here', 14, lineY - 8);

  // Fans: glow zone + spinning blades.
  for (const fan of world.fans) {
    const g = ctx.createRadialGradient(fan.x, fan.y, 10, fan.x, fan.y, fan.radius);
    g.addColorStop(0, 'rgba(56,189,248,0.20)');
    g.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y, fan.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(fan.x, fan.y);
    ctx.rotate(fan.spin);
    ctx.fillStyle = '#e0f2fe';
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.ellipse(0, -26, 9, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#0c4a6e';
    ctx.beginPath();
    ctx.arc(fan.x, fan.y, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ropes.
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  for (const rope of world.ropes) {
    ctx.beginPath();
    ctx.moveTo(rope.a.x, rope.a.y);
    ctx.lineTo(rope.b.x, rope.b.y);
    ctx.stroke();
  }

  // Springs, drawn as coils.
  for (const sp of world.springs) {
    const bx = sp.b ? sp.b.x : sp.ax, by = sp.b ? sp.b.y : sp.ay;
    drawSpring(ctx, sp.a.x, sp.a.y, bx, by, sp.color);
  }

  // Pins.
  for (const pin of world.pins) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(pin.x, pin.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Bodies.
  for (const body of world.bodies) drawBody(ctx, body);

  // Drag line while the player pulls a body.
  if (view && view.dragging && view.dragBody) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(view.dragBody.x, view.dragBody.y);
    ctx.lineTo(view.mouse.x, view.mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Particles (impact dust, explosion sparks).
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpring(ctx, x1, y1, x2, y2, color) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const coils = 8;
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = (i % 2 === 0 ? -1 : 1) * 9;
    ctx.lineTo(x1 + dx * t + nx * off, y1 + dy * t + ny * off);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.kind === 'ball') {
    const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.15, 0, 0, b.r);
    g.addColorStop(0, lighten(b.color));
    g.addColorStop(1, b.color);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (b.isStar) {
      drawStarShape(ctx, 0, 0, b.r * 0.62, '#fff7cc');
    } else {
      // A spin marker so rolling reads.
      ctx.rotate(b.angle);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.8, 0);
      ctx.stroke();
    }
  } else {
    ctx.rotate(b.angle);
    const g = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
    g.addColorStop(0, lighten(b.color));
    g.addColorStop(1, b.color);
    ctx.fillStyle = g;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    // Wood-grain lines on planks.
    if (b.h <= 20) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(-b.w / 2 + 6, 0);
      ctx.lineTo(b.w / 2 - 6, 0);
      ctx.stroke();
    }
    if (b.fixed) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, 6);
    }
  }
  ctx.restore();
}

export function drawStarShape(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(ang) * rad, py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}
