import { BOT_NAMES } from './map-rules.js';

const key = 'arena.skater';
let choice = null;
try {
  const saved = localStorage.getItem(key);
  if (BOT_NAMES.includes(saved)) choice = saved;
} catch {}

export function preferredSkater() {
  return choice;
}

const dialog = document.getElementById('skaterPicker');
const grid = document.getElementById('skaterGrid');
const random = document.getElementById('randomSkater');

function refresh() {
  for (const btn of document.querySelectorAll('[data-skater-picker]'))
    btn.textContent = 'Skater · ' + (choice || 'Random');
  for (const btn of dialog.querySelectorAll('[data-design]'))
    btn.setAttribute('aria-pressed', String(btn.dataset.design === (choice || '')));
}

function choose(name) {
  choice = name;
  try {
    if (name) localStorage.setItem(key, name);
    else localStorage.removeItem(key);
  } catch {}
  refresh();
  dialog.close();
}

for (const [i,name] of BOT_NAMES.entries()) {
  const btn = document.createElement('button');
  btn.dataset.design = name;
  const model = document.createElement('span');
  model.style.backgroundPosition = (i%4)*100/3 + '% ' + Math.floor(i/4)*100/3 + '%';
  btn.append(model, name);
  btn.onclick = () => choose(name);
  grid.appendChild(btn);
}
random.onclick = () => choose(null);
dialog.addEventListener('keydown', e => e.stopPropagation());
dialog.querySelector('button[aria-label="Close"]').onclick = () => dialog.close();

export function bindSkaterPicker(button) {
  button.onclick = e => {
    e.stopPropagation();
    dialog.showModal();
    dialog.querySelector('[aria-pressed=true]').focus();
  };
  refresh();
}
bindSkaterPicker(document.getElementById('skaterButton'));
