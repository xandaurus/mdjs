/*
 * Эмулятор Mega Drive / Genesis (MDJS) — клавиатура и геймпад
 * Автор: Alexander Orel
 *
 * Firefox: слушаем в capture-фазе на window, чтобы клавиши не «съедались»
 * фокусом на <select>/<button>. Стрелки/Z/X/C всегда доходят до пада.
 */
(function (MD) {
"use strict";
const S = MD.S;
// bits: 0U 1D 2L 3R 4B 5C 6A 7START 8X 9Y 10Z 11MODE
// Z/X/C = A/B/C; A/S/D = X/Y/Z; Q = Mode; Enter = Start
const KEYS = {
  ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3,
  KeyX: 4, KeyC: 5, KeyZ: 6, Enter: 7,
  KeyA: 8, KeyS: 9, KeyD: 10, KeyQ: 11
};
// запасные code для раскладок, где e.code пустой/странный
const KEYS_FALLBACK = {
  Up: 0, Down: 1, Left: 2, Right: 3,
  x: 4, c: 5, z: 6, Enter: 7,
  a: 8, s: 9, d: 10, q: 11
};
const keys = new Set();

function codeOf(e) {
  if (e.code && e.code in KEYS) return e.code;
  // Firefox иногда на file:// / при раскладке даёт только key
  const k = e.key;
  if (k === 'ArrowUp' || k === 'Up') return 'ArrowUp';
  if (k === 'ArrowDown' || k === 'Down') return 'ArrowDown';
  if (k === 'ArrowLeft' || k === 'Left') return 'ArrowLeft';
  if (k === 'ArrowRight' || k === 'Right') return 'ArrowRight';
  if (k === 'Enter') return 'Enter';
  if (k && k.length === 1) {
    const low = k.toLowerCase();
    if (low === 'z') return 'KeyZ';
    if (low === 'x') return 'KeyX';
    if (low === 'c') return 'KeyC';
    if (low === 'a') return 'KeyA';
    if (low === 's') return 'KeyS';
    if (low === 'd') return 'KeyD';
    if (low === 'q') return 'KeyQ';
    if (low === 'p') return 'KeyP';
    if (low === 'm') return 'KeyM';
  }
  return e.code || '';
}

function isGameKey(code) {
  return code in KEYS;
}

function onKeyDown(e) {
  const code = codeOf(e);
  if (code === 'F5') { e.preventDefault(); if (MD.act.doSave) MD.act.doSave(); return; }
  if (code === 'F8') { e.preventDefault(); if (MD.act.doLoad) MD.act.doLoad(); return; }
  if (code === 'KeyP' || e.key === 'p' || e.key === 'P') {
    // не перехватываем, если фокус в поле ввода
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    e.preventDefault();
    if (MD.act.togglePause) MD.act.togglePause();
    return;
  }
  if (code === 'KeyM' || e.key === 'm' || e.key === 'M') {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    e.preventDefault();
    if (MD.act.toggleMute) MD.act.toggleMute();
    return;
  }
  if (isGameKey(code)) {
    // убираем фокус с select/button, иначе Firefox ест стрелки
    const t = e.target;
    if (t && (t.tagName === 'SELECT' || t.tagName === 'BUTTON' || t.tagName === 'SUMMARY')) {
      try { t.blur(); } catch (_) {}
    }
    keys.add(code);
    e.preventDefault();
    e.stopPropagation();
    if (typeof MD.updatePad === 'function') MD.updatePad();
  }
}

function onKeyUp(e) {
  const code = codeOf(e);
  if (isGameKey(code)) {
    keys.delete(code);
    e.preventDefault();
    if (typeof MD.updatePad === 'function') MD.updatePad();
  }
}

// capture: true — перехватываем до select/button (критично для Firefox)
window.addEventListener('keydown', onKeyDown, true);
window.addEventListener('keyup', onKeyUp, true);
// если окно потеряло фокус — отпустить клавиши
window.addEventListener('blur', () => { keys.clear(); if (typeof MD.updatePad === 'function') MD.updatePad(); });

MD.updatePad = function updatePad() {
  let v = 0;
  for (const k of keys) {
    const bit = KEYS[k];
    if (bit !== undefined) v |= 1 << bit;
  }
  try {
    const list = navigator.getGamepads && navigator.getGamepads();
    if (list) {
      for (let gi = 0; gi < list.length; gi++) {
        const gp = list[gi];
        if (!gp) continue;
        const b = i => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
        if (b(12) || (gp.axes[1] != null && gp.axes[1] < -0.5)) v |= 1;
        if (b(13) || (gp.axes[1] != null && gp.axes[1] > 0.5)) v |= 2;
        if (b(14) || (gp.axes[0] != null && gp.axes[0] < -0.5)) v |= 4;
        if (b(15) || (gp.axes[0] != null && gp.axes[0] > 0.5)) v |= 8;
        if (b(2)) v |= 0x40; // A
        if (b(0)) v |= 0x10; // B
        if (b(1)) v |= 0x20; // C
        if (b(9)) v |= 0x80; // Start
        if (b(3)) v |= 0x100;
        if (b(4)) v |= 0x200;
        if (b(5)) v |= 0x400;
        if (b(8)) v |= 0x800;
        break; // первый подключённый
      }
    }
  } catch (e) {}

  v |= (MD.touch && MD.touch.v) || 0;

  if (S.g) {
    if (!S.g.pad) S.g.pad = [0, 0];
    S.g.pad[0] = v | 0;
  }
  window.__pad = v | 0;
  return v | 0;
};
})(window.MD = window.MD || {});
