import { byId } from './dom.js';
import { canVoteForMap } from './secret-maps.js';
import { recordFor } from './arcade-records.js';
import { sfx } from './audio.js';

export function arenaChoice(arena) {
  const button = document.createElement('button');
  button.className = 'arena-choice';
  button.dataset.arena = arena.id;
  const image = document.createElement('img');
  image.src = './assets/arenas/' + arena.id + '.webp';
  image.alt = '';
  image.draggable = false;
  const caption = document.createElement('span');
  caption.textContent = arena.name;
  button.append(image, caption);
  return button;
}

export function createLauncher({ arenas, play, explore, online, mode, setMode }) {
  const root = byId('menu'), cabinet = byId('cabinet'), front = byId('front');
  const maps = byId('maps'), modes = byId('modes'), settings = byId('preferences');
  const controls = byId('controls'), panel = byId('pausevolume');
  let opener = null;
  const home = () => {
    if (panel.parentNode === settings) {
      panel.style.display = '';
      byId('clickcatch').append(panel);
    }
    cabinet.hidden = true;
    front.hidden = false;
    if (!root.hidden) opener?.focus({ preventScroll: true });
    opener = null;
  };
  const close = () => {
    root.hidden = true;
    root.inert = false;
    home();
    document.activeElement?.blur();
  };
  const open = () => {
    root.hidden = false;
    root.inert = false;
    home();
  };
  const setSelectedMode = () => {
    for (const button of modes.children) button.setAttribute('aria-pressed', button.dataset.mode === mode());
  };
  const choose = id => {
    close();
    play(id);
  };
  function populate() {
    maps.replaceChildren();
    setSelectedMode();
    for (const arena of arenas) {
      if (!canVoteForMap(arena)) continue;
      const button = arenaChoice(arena);
      const { best, medal } = recordFor(arena.id, mode());
      if (best || medal) {
        const stamp = document.createElement('strong');
        stamp.className = 'arena-record';
        stamp.dataset.medal = medal;
        stamp.textContent = best ? best.toLocaleString() : 'Win';
        const place = ['', 'Gold', 'Silver', 'Bronze'][medal];
        button.setAttribute('aria-label', [arena.name, place, best && 'Best score ' + best].filter(Boolean).join(', '));
        button.append(stamp);
      }
      button.addEventListener('click', () => choose(arena.id));
      maps.append(button);
    }
  }
  function show(id, panelName, title) {
    opener = byId(id);
    front.hidden = true;
    cabinet.hidden = false;
    byId('cabtitle').textContent = title;
    modes.hidden = maps.hidden = panelName !== 'maps';
    settings.hidden = panelName !== 'preferences';
    controls.hidden = panelName !== 'controls';
    if (!maps.hidden) populate();
    if (!settings.hidden) {
      panel.style.display = '';
      settings.prepend(panel);
    }
    cabinet.scrollTop = 0;
    byId('back').focus({ preventScroll: true });
  }
  byId('quick').onclick = () => choose('pinball');
  byId('choose').onclick = () => show('choose', 'maps', 'Choose arena');
  byId('online').onclick = () => { root.inert = true; online(); };
  byId('explore').onclick = () => { close(); explore(); };
  byId('settings').onclick = () => show('settings', 'preferences', 'Settings');
  byId('guide').onclick = () => show('guide', 'controls', 'Controls');
  byId('back').onclick = home;
  for (const button of modes.children) button.onclick = () => {
    setMode(button.dataset.mode);
    populate();
  };
  root.addEventListener('click', event => {
    if (event.target.closest('button')) sfx('tap');
  }, true);
  window.addEventListener('keydown', e => {
    if (root.hidden || root.inert || e.target.closest?.('#vr-entry, #mpOverlay, input')) return;
    if (e.key === 'Escape' && !cabinet.hidden) { home(); return; }
    if (e.key === 'Enter' && !root.contains(e.target) && !front.hidden) {
      e.preventDefault();
      byId('quick').click();
      return;
    }
    if (!e.key.startsWith('Arrow')) return;
    const actions = [...root.querySelectorAll('button')].filter(b => b.getClientRects().length);
    const index = actions.indexOf(document.activeElement);
    const columns = !maps.hidden && maps.contains(e.target)
      ? getComputedStyle(maps).gridTemplateColumns.split(' ').length : 1;
    const delta = { ArrowUp: -columns, ArrowDown: columns, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    actions[index < 0 ? 0 : (index + delta + actions.length) % actions.length]?.focus();
    e.preventDefault();
    sfx('tap');
  });
  return { open, close };
}
