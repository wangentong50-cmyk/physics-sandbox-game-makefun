// ui.js — the toolbar, goal panel and HUD: all DOM, no physics.
// The game canvas is plain DOM + canvas so the page needs no framework.
import { TOOLS } from './tools.js';
import { GOALS } from './world.js';

export function buildToolbar(onTool, onAction) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  for (const tool of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.dataset.tool = tool.id;
    btn.title = `${tool.name} — ${tool.hint}`;
    btn.innerHTML = `<span class="icon">${tool.icon}</span><span class="label">${tool.name}</span>`;
    btn.addEventListener('click', () => onTool(tool.id));
    bar.appendChild(btn);
  }
  const sep = document.createElement('div');
  sep.className = 'sep';
  bar.appendChild(sep);
  for (const [id, label, title] of [
    ['pause', '⏸ Pause', 'Freeze the simulation'],
    ['clear', '🗑 Clear', 'Remove everything'],
    ['tower', '🗼 Tower', 'Build a tower to smash'],
    ['bridge', '🌉 Bridge', 'Build a rope bridge'],
    ['dominoes', '🎲 Dominoes', 'Set up a domino run'],
    ['pendulum', '🔨 Wrecker', 'Swing the wrecking ball'],
    ['catapult', '🚀 Catapult', 'Launch the ball'],
  ]) {
    const btn = document.createElement('button');
    btn.className = 'action';
    btn.dataset.action = id;
    btn.title = title;
    btn.textContent = label;
    btn.addEventListener('click', () => onAction(id));
    bar.appendChild(btn);
  }
  const slider = document.createElement('label');
  slider.className = 'gravity';
  slider.innerHTML = `Gravity <input id="gravity" type="range" min="0" max="1800" step="50" value="900"> <span id="gravity-val">900</span>`;
  bar.appendChild(slider);
  const flip = document.createElement('button');
  flip.className = 'action';
  flip.dataset.action = 'flip';
  flip.title = 'Reverse gravity — everything falls up';
  flip.textContent = '⬆⬇ Flip gravity';
  flip.addEventListener('click', () => onAction('flip'));
  bar.appendChild(flip);
}

export function setActiveTool(id) {
  for (const btn of document.querySelectorAll('#toolbar .tool')) {
    btn.classList.toggle('active', btn.dataset.tool === id);
  }
  const tool = TOOLS.find((t) => t.id === id);
  document.getElementById('hint').textContent = tool ? tool.hint : '';
}

export function buildGoals() {
  const panel = document.getElementById('goals');
  panel.innerHTML = '<h2>Goals</h2>';
  for (const goal of GOALS) {
    const div = document.createElement('div');
    div.className = 'goal';
    div.id = `goal-${goal.id}`;
    div.innerHTML = `<span class="check">○</span><div><b>${goal.name}</b><small>${goal.hint}</small></div>`;
    panel.appendChild(div);
  }
}

export function updateGoals(done) {
  for (const goal of GOALS) {
    const el = document.getElementById(`goal-${goal.id}`);
    if (!el) continue;
    const isDone = !!done[goal.id];
    el.classList.toggle('done', isDone);
    el.querySelector('.check').textContent = isDone ? '✓' : '○';
  }
}

export function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => el.classList.remove('show'), 1600);
}

export function updateStats(world, fps) {
  document.getElementById('stat-bodies').textContent = world.bodies.length;
  document.getElementById('stat-links').textContent = world.springs.length + world.ropes.length;
  document.getElementById('stat-fps').textContent = Math.round(fps);
}
