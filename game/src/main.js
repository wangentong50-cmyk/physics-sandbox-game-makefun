// main.js — boots the game: canvas, input, the simulation loop, and
// the ?shot= scenes the maker uses to photograph the game.
import { stepWorld } from './physics.js';
import { createWorld, clearWorld, checkGoals, presetTower, presetBridge, presetDominoes, presetPendulum, presetCatapult, addBall, addBox, addStar, addFan } from './world.js';
import { drawWorld } from './render.js';
import { clickTool, bodyAt, burst, updateEffects } from './tools.js';
import { buildToolbar, setActiveTool, buildGoals, updateGoals, showToast, updateStats } from './ui.js';
import { thud, pop } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // cover | tower | bridge | smash | null

const world = createWorld(1280, 720);
canvas.width = 1280;
canvas.height = 720;

let tool = 'grab';
let state = { firstBody: null, dragging: null, dragOffset: { x: 0, y: 0 } };
let mouse = { x: 0, y: 0 };
let lastTime = performance.now();
let fps = 60;
let goalsDone = { star: false, stack: false, smash: false };
let impactsThisFrame = 0;

world.onImpact = (speed, x, y) => {
  impactsThisFrame++;
  if (speed > 500) {
    world.knocked++;
    burst(world, x, y, '#fde68a', 8);
    thud(speed);
  }
};

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener('pointerdown', (event) => {
  const p = canvasPos(event);
  mouse = p;
  if (tool === 'grab') {
    const body = bodyAt(world, p.x, p.y);
    if (body && !body.fixed) {
      state.dragging = body;
      state.dragOffset = { x: p.x - body.x, y: p.y - body.y };
      canvas.setPointerCapture(event.pointerId);
    }
  } else {
    const msg = clickTool(world, state, tool, p.x, p.y);
    if (tool === 'bomb') pop();
    if (msg) showToast(msg);
  }
});

canvas.addEventListener('pointermove', (event) => {
  mouse = canvasPos(event);
  if (state.dragging) {
    const b = state.dragging;
    const tx = mouse.x - state.dragOffset.x, ty = mouse.y - state.dragOffset.y;
    // Springy drag: the body chases the pointer, so flings feel weighty.
    b.vx += (tx - b.x) * 0.35;
    b.vy += (ty - b.y) * 0.35;
    b.vx *= 0.82; b.vy *= 0.82;
  }
});

canvas.addEventListener('pointerup', () => { state.dragging = null; });
canvas.addEventListener('pointerleave', () => { state.dragging = null; });

function selectTool(id) {
  tool = id;
  state.firstBody = null;
  setActiveTool(id);
}

function doAction(id) {
  switch (id) {
    case 'pause':
      world.paused = !world.paused;
      document.querySelector('[data-action="pause"]').textContent = world.paused ? '▶ Resume' : '⏸ Pause';
      showToast(world.paused ? 'Paused' : 'Running');
      break;
    case 'clear': clearWorld(world); showToast('Cleared — build something new'); break;
    case 'tower': presetTower(world); showToast('Tower built — smash it!'); break;
    case 'bridge': presetBridge(world); showToast('Bridge built — roll the ball across'); break;
    case 'dominoes': presetDominoes(world); showToast('Dominoes set — tip the first one'); break;
    case 'pendulum': presetPendulum(world); showToast('Wrecking ball ready — drag it back and let go'); break;
    case 'catapult': presetCatapult(world); showToast('Catapult armed — pull the ball back'); break;
    case 'flip':
      world.gravity = -world.gravity;
      showToast(world.gravity < 0 ? 'Gravity flipped — everything falls up!' : 'Gravity restored');
      break;
  }
}

buildToolbar(selectTool, doAction);
buildGoals();
selectTool('grab');

document.getElementById('gravity').addEventListener('input', (event) => {
  const v = Number(event.target.value);
  world.gravity = v;
  document.getElementById('gravity-val').textContent = v;
});

// Keyboard shortcuts: 1-0 pick tools, Space pauses, C clears, F flips gravity.
window.addEventListener('keydown', (event) => {
  const keys = ['grab', 'ball', 'box', 'plank', 'spring', 'rope', 'fan', 'pin', 'bomb', 'erase'];
  const idx = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].indexOf(event.key);
  if (idx >= 0) selectTool(keys[idx]);
  else if (event.key === ' ') { event.preventDefault(); doAction('pause'); }
  else if (event.key === 'c' || event.key === 'C') doAction('clear');
  else if (event.key === 'f' || event.key === 'F') doAction('flip');
});

// ---- Screenshot scenes: ?shot=<name> builds a scene and runs it ----
// The maker photographs these with a headless browser; the game also
// starts on one of them so the first screen is never empty.
function buildShot(name) {
  if (name === 'tower') {
    presetTower(world);
    // Knock the tower over mid-flight for the "mid-collapse" shot.
    const top = world.bodies[world.bodies.length - 2];
    if (top) { top.vx = 260; top.av = 1.2; }
    addBall(world, 180, 200, 34);
  } else if (name === 'bridge') {
    presetBridge(world);
    const ball = world.bodies.find((b) => b.kind === 'ball');
    if (ball) { ball.x = world.width / 2; ball.y = world.bounds.floor - 260; ball.vx = 120; }
  } else if (name === 'smash') {
    presetPendulum(world);
    const wreck = world.bodies.find((b) => b.color === '#dc2626');
    if (wreck) { wreck.x = world.width / 2 - 420; wreck.y = 300; wreck.vx = 500; }
  } else if (name === 'catapult') {
    presetCatapult(world);
    const ball = world.bodies.find((b) => b.kind === 'ball' && !b.isStar);
    if (ball) { ball.x = 560; ball.y = 260; ball.vx = 420; ball.vy = -260; }
  } else {
    // Cover: a busy yard — tower, bridge planks, fans, balls mid-air.
    presetTower(world);
    addFan(world, 180, 420);
    addFan(world, world.width - 180, 380);
    addBall(world, 200, 160, 30);
    addBall(world, world.width - 220, 120, 24);
    addBox(world, 420, 200, 70, 70);
    addBox(world, world.width - 420, 240, 70, 70);
    const star = world.star;
    if (star) { star.vx = 60; }
  }
  // Let the scene settle / fly before the photograph.
  const steps = name === 'smash' ? 55 : name === 'tower' ? 70 : 45;
  for (let i = 0; i < steps; i++) stepWorld(world, 1 / 60);
}

if (SHOT) buildShot(SHOT);
else buildShot('cover');

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  fps = fps * 0.95 + (1 / Math.max(dt, 1e-4)) * 0.05;
  impactsThisFrame = 0;
  if (!world.paused) {
    stepWorld(world, dt);
    updateEffects(world, dt);
  }
  drawWorld(ctx, world, { dragging: !!state.dragging, dragBody: state.dragging, mouse });
  const done = checkGoals(world);
  if (JSON.stringify(done) !== JSON.stringify(goalsDone)) {
    goalsDone = done;
    for (const key of Object.keys(done)) {
      if (done[key]) showToast(`Goal complete: ${key === 'star' ? 'Star knocked down!' : key === 'stack' ? 'Five high!' : 'Smash!'}`);
    }
  }
  updateGoals(done);
  updateStats(world, fps);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
