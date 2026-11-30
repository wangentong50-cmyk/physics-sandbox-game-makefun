// tools.js — the build tools: what each toolbar tool does when the
// player clicks or drags on the canvas, plus the grab/drag joint.
import { makeBall, makeBox, makeSpring, makeRope, makePin, explode } from './physics.js';
import { addBall, addBox, addPlank, addFan } from './world.js';

export const TOOLS = [
  { id: 'grab', name: 'Grab', icon: '✋', hint: 'Drag bodies, fling them around' },
  { id: 'ball', name: 'Ball', icon: '●', hint: 'Click to drop a bouncy ball' },
  { id: 'box', name: 'Box', icon: '■', hint: 'Click to drop a box' },
  { id: 'plank', name: 'Plank', icon: '▬', hint: 'Click to drop a plank' },
  { id: 'spring', name: 'Spring', icon: '∿', hint: 'Click two bodies to link them with a spring' },
  { id: 'rope', name: 'Rope', icon: '⌒', hint: 'Click two bodies to tie them with a rope' },
  { id: 'fan', name: 'Fan', icon: '✻', hint: 'Click to place a wind fan' },
  { id: 'pin', name: 'Pin', icon: '📌', hint: 'Click a body to pin it in place' },
  { id: 'bomb', name: 'Bomb', icon: '💥', hint: 'Click to explode' },
  { id: 'erase', name: 'Erase', icon: '⌫', hint: 'Click a body, spring or rope to remove it' },
];

/** Find the topmost body under a point. */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.kind === 'ball') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = x - b.x, dy = y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

function springAt(world, x, y) {
  for (let i = world.springs.length - 1; i >= 0; i--) {
    const sp = world.springs[i];
    const bx = sp.b ? sp.b.x : sp.ax, by = sp.b ? sp.b.y : sp.ay;
    const mx = (sp.a.x + bx) / 2, my = (sp.a.y + by) / 2;
    if (Math.hypot(x - mx, y - my) < 26) return { type: 'spring', item: sp, index: i };
  }
  for (let i = world.ropes.length - 1; i >= 0; i--) {
    const r = world.ropes[i];
    const mx = (r.a.x + r.b.x) / 2, my = (r.a.y + r.b.y) / 2;
    if (Math.hypot(x - mx, y - my) < 26) return { type: 'rope', item: r, index: i };
  }
  return null;
}

/**
 * Handle a click with the active tool. `state` carries transient
 * interaction state (first click of a two-click tool, drag joint).
 * Returns a short message for the HUD, or null.
 */
export function clickTool(world, state, tool, x, y) {
  const body = bodyAt(world, x, y);
  switch (tool) {
    case 'ball': addBall(world, x, y, 14 + Math.random() * 18); return 'Ball dropped';
    case 'box': addBox(world, x, y, 44 + Math.random() * 30, 44 + Math.random() * 30); return 'Box dropped';
    case 'plank': addPlank(world, x, y, (Math.random() - 0.5) * 0.6); return 'Plank dropped';
    case 'fan': addFan(world, x, y); return 'Fan placed — it blows bodies away';
    case 'bomb': {
      explode(world, x, y);
      burst(world, x, y, '#f97316', 26);
      return 'Boom!';
    }
    case 'pin': {
      if (!body) return 'Click a body to pin it';
      const pin = makePin(body);
      world.pins.push(pin);
      body.fixed = true;
      return 'Pinned';
    }
    case 'erase': {
      if (body) {
        removeBody(world, body);
        return 'Removed';
      }
      const link = springAt(world, x, y);
      if (link) {
        if (link.type === 'spring') world.springs.splice(link.index, 1);
        else world.ropes.splice(link.index, 1);
        return 'Link removed';
      }
      for (let i = world.fans.length - 1; i >= 0; i--) {
        if (Math.hypot(x - world.fans[i].x, y - world.fans[i].y) < 30) {
          world.fans.splice(i, 1);
          return 'Fan removed';
        }
      }
      return null;
    }
    case 'spring':
    case 'rope': {
      if (!body) return 'Click a body first';
      if (!state.firstBody) {
        state.firstBody = body;
        return `First end set — click another body`;
      }
      const first = state.firstBody;
      state.firstBody = null;
      if (first === body) return 'Pick two different bodies';
      if (tool === 'spring') world.springs.push(makeSpring(first, body, { stiffness: 0.03 }));
      else world.ropes.push(makeRope(first, body));
      return tool === 'spring' ? 'Spring linked' : 'Rope tied';
    }
    default: return null;
  }
}

/** Remove a body and every link or pin that touches it. */
export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.springs = world.springs.filter((s) => s.a !== body && s.b !== body);
  world.ropes = world.ropes.filter((r) => r.a !== body && r.b !== body);
  world.pins = world.pins.filter((p) => p.body !== body);
  if (world.star === body) world.star = null;
}

/** Spawn a burst of particles (explosions, hard impacts). */
export function burst(world, x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 260;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 60,
      size: 2 + Math.random() * 4, color,
      life: 0.5 + Math.random() * 0.4, max: 0.9,
    });
  }
}

/** Update particles and fan spin; called once per frame. */
export function updateEffects(world, dt) {
  for (const fan of world.fans) fan.spin += dt * 9;
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 300 * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
}
