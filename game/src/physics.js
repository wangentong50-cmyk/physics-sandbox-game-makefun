// physics.js — a small 2D rigid-body engine for the sandbox.
// Bodies are circles or oriented boxes; the world steps them with
// semi-implicit Euler, resolves contacts with impulses, and satisfies
// spring / rope / pin constraints. No external library.
export const GRAVITY_DEFAULT = 900; // px / s^2, downward

let nextId = 1;

/** Make a circular body. */
export function makeBall(x, y, r, opts = {}) {
  return {
    id: nextId++, kind: 'ball', x, y, r,
    vx: 0, vy: 0, angle: 0, av: 0,
    mass: Math.PI * r * r / 1000,
    restitution: opts.bouncy ? 0.85 : 0.35,
    friction: opts.friction ?? 0.25,
    color: opts.color ?? '#f59e0b',
    fixed: false, asleep: false, label: opts.label ?? '',
  };
}

/** Make an oriented box body (w, h in px, angle in radians). */
export function makeBox(x, y, w, h, opts = {}) {
  return {
    id: nextId++, kind: 'box', x, y, w, h,
    vx: 0, vy: 0, angle: opts.angle ?? 0, av: 0,
    mass: (w * h) / 1000,
    restitution: opts.bouncy ? 0.7 : 0.15,
    friction: opts.friction ?? 0.5,
    color: opts.color ?? '#38bdf8',
    fixed: !!opts.fixed, asleep: false, label: opts.label ?? '',
  };
}

/** A spring between two bodies (or a body and a fixed point). */
export function makeSpring(a, b, opts = {}) {
  const ax = a.x, ay = a.y, bx = b ? b.x : opts.x, by = b ? b.y : opts.y;
  const rest = opts.rest ?? Math.hypot(bx - ax, by - ay);
  return { id: nextId++, kind: 'spring', a, b: b ?? null, ax: opts.x ?? ax, ay: opts.y ?? ay, rest, stiffness: opts.stiffness ?? 0.02, color: '#f472b6' };
}

/** A rope: a distance constraint that only pulls, never pushes. */
export function makeRope(a, b, opts = {}) {
  const len = opts.length ?? Math.hypot(b.x - a.x, b.y - a.y);
  return { id: nextId++, kind: 'rope', a, b, length: len, color: '#e2e8f0' };
}

/** A pin: fixes a body in place at its current position. */
export function makePin(body) {
  return { id: nextId++, kind: 'pin', body, x: body.x, y: body.y };
}

function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  return [
    { x: b.x - hw * c + hh * s, y: b.y - hw * s - hh * c },
    { x: b.x + hw * c + hh * s, y: b.y + hw * s - hh * c },
    { x: b.x + hw * c - hh * s, y: b.y + hw * s + hh * c },
    { x: b.x - hw * c - hh * s, y: b.y - hw * s + hh * c },
  ];
}

function project(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function satOverlap(a, b) {
  const ca = boxCorners(a), cb = boxCorners(b);
  const axes = [];
  for (const [p, q] of [[ca[0], ca[1]], [ca[1], ca[2]], [cb[0], cb[1]], [cb[1], cb[2]]]) {
    const ex = q.x - p.x, ey = q.y - p.y;
    const len = Math.hypot(ex, ey) || 1;
    axes.push({ x: -ey / len, y: ex / len });
  }
  let best = null;
  for (const ax of axes) {
    const pa = project(ca, ax.x, ax.y), pb = project(cb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (!best || overlap < best.overlap) best = { overlap, nx: ax.x, ny: ax.y };
  }
  // Face the normal from a toward b.
  if ((b.x - a.x) * best.nx + (b.y - a.y) * best.ny < 0) { best.nx = -best.nx; best.ny = -best.ny; }
  return best;
}

function closestPointOnBox(ball, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = ball.x - box.x, dy = ball.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const cx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
  const cy = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
  const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
  return { x: box.x + cx * cc - cy * ss, y: box.y + cx * ss + cy * cc, inside: lx === cx && ly === cy };
}

/** One contact impulse between two bodies. nx, ny point from a to b. */
function applyImpulse(a, b, nx, ny, depth, impact) {
  const invA = a.fixed ? 0 : 1 / a.mass;
  const invB = b.fixed ? 0 : 1 / b.mass;
  const sum = invA + invB;
  if (sum === 0) return;
  // Positional correction (split by inverse mass).
  const corr = Math.max(depth - 0.5, 0) * 0.8 / sum;
  a.x -= nx * corr * invA; a.y -= ny * corr * invA;
  b.x += nx * corr * invB; b.y += ny * corr * invB;
  // Velocity impulse along the normal.
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const e = Math.min(a.restitution, b.restitution);
    const j = -(1 + e) * vn / sum;
    a.vx -= j * nx * invA; a.vy -= j * ny * invA;
    b.vx += j * nx * invB; b.vy += j * ny * invB;
    // Coulomb friction, tangent to the contact.
    const tx = -ny, ty = nx;
    const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    const jt = Math.max(-mu * j, Math.min(mu * j, -vt / sum));
    a.vx -= jt * tx * invA; a.vy -= jt * ty * invA;
    b.vx += jt * tx * invB; b.vy += jt * ty * invB;
    if (impact) impact(Math.abs(vn), (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  // A little spin from off-centre hits keeps boxes tumbling believably.
  if (a.kind === 'box' && !a.fixed) a.av += (Math.random() - 0.5) * 0.002 * Math.abs(vn);
  if (b.kind === 'box' && !b.fixed) b.av += (Math.random() - 0.5) * 0.002 * Math.abs(vn);
}

/**
 * Step the world one fixed step (dt seconds).
 * world: { bodies, springs, ropes, pins, fans, gravity, bounds, onImpact }
 */
export function stepWorld(world, dt) {
  const { bodies, gravity } = world;
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const b of bodies) {
      if (b.fixed) continue;
      // Wind from fans.
      for (const f of world.fans) {
        const dx = b.x - f.x, dy = b.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < f.radius && d > 1) {
          const push = f.power * (1 - d / f.radius);
          b.vx += (dx / d) * push * h * 60;
          b.vy += (dy / d) * push * h * 60;
        }
      }
      b.vy += gravity * h;
      b.vx *= 0.999; b.vy *= 0.999;
      b.x += b.vx * h; b.y += b.vy * h;
      b.angle += b.av * h;
      b.av *= 0.995;
      // Floor and walls.
      const r = b.kind === 'ball' ? b.r : Math.max(b.w, b.h) / 2;
      if (b.y + r > world.bounds.floor) {
        b.y = world.bounds.floor - r;
        if (b.vy > 0) {
          if (b.vy > 220 && world.onImpact) world.onImpact(b.vy, b.x, world.bounds.floor);
          b.vy = -b.vy * b.restitution;
          b.vx *= 0.92;
          if (Math.abs(b.vy) < 25) b.vy = 0;
        }
      }
      if (b.x - r < world.bounds.left) { b.x = world.bounds.left + r; b.vx = Math.abs(b.vx) * b.restitution; }
      if (b.x + r > world.bounds.right) { b.x = world.bounds.right - r; b.vx = -Math.abs(b.vx) * b.restitution; }
      if (b.y - r < world.bounds.top) { b.y = world.bounds.top + r; b.vy = Math.abs(b.vy) * b.restitution; }
    }
    // Pairwise contacts.
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.fixed && b.fixed) continue;
        if (a.kind === 'ball' && b.kind === 'ball') {
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy), min = a.r + b.r;
          if (d > 0 && d < min) applyImpulse(a, b, dx / d, dy / d, min - d, world.onImpact);
        } else if (a.kind === 'ball' && b.kind === 'box') {
          const cp = closestPointOnBox(a, b);
          const dx = a.x - cp.x, dy = a.y - cp.y;
          const d = Math.hypot(dx, dy);
          if (d < a.r) {
            const nx = d > 0.01 ? dx / d : 0, ny = d > 0.01 ? dy / d : -1;
            applyImpulse(b, a, nx, ny, a.r - d, world.onImpact);
          }
        } else if (a.kind === 'box' && b.kind === 'ball') {
          const cp = closestPointOnBox(b, a);
          const dx = b.x - cp.x, dy = b.y - cp.y;
          const d = Math.hypot(dx, dy);
          if (d < b.r) {
            const nx = d > 0.01 ? dx / d : 0, ny = d > 0.01 ? dy / d : -1;
            applyImpulse(a, b, nx, ny, b.r - d, world.onImpact);
          }
        } else {
          const hit = satOverlap(a, b);
          if (hit) applyImpulse(a, b, hit.nx, hit.ny, hit.overlap, world.onImpact);
        }
      }
    }
    // Springs pull toward their rest length; ropes only stop stretching.
    for (const sp of world.springs) {
      const bx = sp.b ? sp.b.x : sp.ax, by = sp.b ? sp.b.y : sp.ay;
      const dx = bx - sp.a.x, dy = by - sp.a.y;
      const d = Math.hypot(dx, dy) || 1;
      const f = (d - sp.rest) * sp.stiffness;
      const fx = (dx / d) * f, fy = (dy / d) * f;
      if (!sp.a.fixed) { sp.a.vx += fx / sp.a.mass; sp.a.vy += fy / sp.a.mass; }
      if (sp.b && !sp.b.fixed) { sp.b.vx -= fx / sp.b.mass; sp.b.vy -= fy / sp.b.mass; }
    }
    for (const rope of world.ropes) {
      const dx = rope.b.x - rope.a.x, dy = rope.b.y - rope.a.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > rope.length) {
        const corr = (d - rope.length) / 2;
        const nx = dx / d, ny = dy / d;
        if (!rope.a.fixed) { rope.a.x += nx * corr; rope.a.y += ny * corr; }
        if (!rope.b.fixed) { rope.b.x -= nx * corr; rope.b.y -= ny * corr; }
      }
    }
    // Pins hold their body still.
    for (const pin of world.pins) {
      pin.body.x = pin.x; pin.body.y = pin.y;
      pin.body.vx = 0; pin.body.vy = 0; pin.body.av = 0;
    }
  }
}

/** Radial explosion: flings nearby bodies away from (x, y). */
export function explode(world, x, y, power = 900, radius = 260) {
  for (const b of world.bodies) {
    if (b.fixed) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < radius) {
      const f = power * (1 - d / radius) / b.mass;
      b.vx += (dx / d) * f; b.vy += (dy / d) * f - power * 0.25 / b.mass;
      b.av += (Math.random() - 0.5) * 6;
    }
  }
}
