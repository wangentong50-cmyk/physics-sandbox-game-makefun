// world.js — the sandbox state: what lives in the scene, the build
// presets, and the three goals that give free play a target.
import { makeBall, makeBox, makeSpring, makeRope, makePin } from './physics.js';

export const PALETTE = {
  ball: ['#f59e0b', '#ef4444', '#22c55e', '#a855f7', '#ec4899'],
  box: ['#38bdf8', '#34d399', '#fbbf24', '#fb7185', '#a78bfa'],
};

let colorCycle = 0;
export function nextColor(kind) {
  const list = PALETTE[kind] ?? PALETTE.ball;
  return list[(colorCycle++) % list.length];
}

export function createWorld(width, height) {
  return {
    width, height,
    gravity: 900,
    paused: false,
    bodies: [], springs: [], ropes: [], pins: [], fans: [],
    particles: [],
    bounds: { left: 0, top: 0, right: width, floor: height - 46 },
    score: 0,
    knocked: 0, // bodies knocked off their perch, for goals
    onImpact: null,
    star: null, // the golden star body for the "knock it down" goal
  };
}

export function clearWorld(world) {
  world.bodies.length = 0;
  world.springs.length = 0;
  world.ropes.length = 0;
  world.pins.length = 0;
  world.fans.length = 0;
  world.particles.length = 0;
  world.star = null;
  world.knocked = 0;
}

export function addBall(world, x, y, r = 22) {
  const b = makeBall(x, y, r, { color: nextColor('ball') });
  world.bodies.push(b);
  return b;
}

export function addBox(world, x, y, w = 64, h = 64, opts = {}) {
  const b = makeBox(x, y, w, h, { color: nextColor('box'), ...opts });
  world.bodies.push(b);
  return b;
}

export function addPlank(world, x, y, angle = 0) {
  return addBox(world, x, y, 130, 18, { angle, color: '#d97706', friction: 0.6 });
}

export function addFan(world, x, y) {
  const fan = { id: Date.now() + Math.random(), x, y, radius: 190, power: 14, spin: 0 };
  world.fans.push(fan);
  return fan;
}

/** A golden star the player must knock off its perch (goal 1). */
export function addStar(world, x, y) {
  const star = makeBall(x, y, 26, { color: '#facc15', label: 'star' });
  star.isStar = true;
  world.bodies.push(star);
  world.star = star;
  return star;
}

// ---- Presets: one-click scenes to play with, break and rebuild ----

/** A tall tower of boxes with a star on top. */
export function presetTower(world) {
  clearWorld(world);
  const cx = world.width / 2, floor = world.bounds.floor;
  // Brickwork: alternate rows offset by half a box so each box bridges
  // the joint below it — the tower stands until something hits it.
  for (let row = 0; row < 7; row++) {
    const y = floor - 32 - row * 64;
    const offset = row % 2 === 0 ? 0 : 34;
    const n = row % 2 === 0 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 68 + offset - (row % 2 ? 34 : 0);
      addBox(world, x, y, 64, 64);
    }
  }
  addStar(world, cx, floor - 32 - 7 * 64 - 40);
  addBall(world, cx - 320, floor - 60, 30);
}

/** A rope bridge across two cliffs, with a ball to roll over it. */
export function presetBridge(world) {
  clearWorld(world);
  const floor = world.bounds.floor;
  const left = addBox(world, 150, floor - 90, 180, 180, { fixed: true, color: '#78716c' });
  const right = addBox(world, world.width - 150, floor - 90, 180, 180, { fixed: true, color: '#78716c' });
  let prev = left;
  const planks = [];
  for (let i = 0; i < 7; i++) {
    const p = addPlank(world, 260 + i * 86, floor - 190);
    planks.push(p);
    world.ropes.push(makeRope(prev, p, { length: 92 }));
    prev = p;
  }
  world.ropes.push(makeRope(prev, right, { length: 92 }));
  addBall(world, 150, floor - 260, 26);
  addStar(world, world.width - 150, floor - 260);
}

/** A domino run that ends in a star. */
export function presetDominoes(world) {
  clearWorld(world);
  const floor = world.bounds.floor;
  for (let i = 0; i < 12; i++) {
    const x = 120 + i * 62;
    const y = floor - 55;
    addBox(world, x, y, 16, 110, { color: i % 2 ? '#f97316' : '#0ea5e9' });
  }
  // A ramp at the end, star waiting behind it.
  addBox(world, 120 + 12 * 62 + 60, floor - 40, 150, 18, { angle: -0.35, color: '#d97706' });
  addStar(world, 120 + 12 * 62 + 190, floor - 60);
  addBall(world, 60, floor - 120, 26);
}

/** A pendulum: a heavy ball on a rope, a tower to smash. */
export function presetPendulum(world) {
  clearWorld(world);
  const floor = world.bounds.floor;
  const anchor = makeBox(world.width / 2 - 160, 120, 30, 30, { fixed: true, color: '#78716c' });
  const wreck = makeBall(world.width / 2 - 160, 330, 42, { color: '#dc2626' });
  wreck.mass = 9;
  world.bodies.push(wreck);
  world.ropes.push(makeRope(anchor, wreck, { length: 210 }));
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 3 - Math.min(row, 2); i++) {
      addBox(world, world.width / 2 + 180 + (i - 1) * 68, floor - 32 - row * 64, 64, 64);
    }
  }
  addStar(world, world.width / 2 + 180, floor - 32 - 4 * 64 - 40);
}

/** A springy catapult: pull the ball back, let go, watch it fly. */
export function presetCatapult(world) {
  clearWorld(world);
  const floor = world.bounds.floor;
  const base = addBox(world, 220, floor - 20, 260, 40, { fixed: true, color: '#78716c' });
  const arm = addPlank(world, 320, floor - 90, 0);
  arm.w = 220;
  const pivot = makePin(arm);
  pivot.x = 260; pivot.y = floor - 70;
  world.pins.push(pivot);
  const ball = addBall(world, 400, floor - 130, 26);
  world.springs.push(makeSpring(ball, null, { x: 480, y: floor - 260, rest: 60, stiffness: 0.05 }));
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3; i++) addBox(world, world.width - 260 + (i - 1) * 68, floor - 32 - row * 64, 64, 64);
  }
  addStar(world, world.width - 260, floor - 32 - 3 * 64 - 40);
  return { base, arm, ball };
}

// ---- Goals: three targets that make the sandbox a game ----

export const GOALS = [
  { id: 'star', name: 'Knock the star down', hint: 'Hit the golden star so it touches the floor.' },
  { id: 'stack', name: 'Stack five high', hint: 'Get five boxes stacked above the blue line.' },
  { id: 'smash', name: 'Smash 10 things', hint: 'Hard impacts count — break the tower apart.' },
];

/** Recompute which goals are done, from the world state. */
export function checkGoals(world) {
  const done = { star: false, stack: false, smash: false };
  const floor = world.bounds.floor;
  if (world.star && world.star.y + world.star.r >= floor - 2) done.star = true;
  // Stack: count boxes whose centres sit above the line, in one column.
  const lineY = floor - 5 * 64 - 40;
  const high = world.bodies.filter((b) => b.kind === 'box' && !b.fixed && b.y < lineY);
  if (high.length >= 5) done.stack = true;
  if (world.knocked >= 10) done.smash = true;
  return done;
}
