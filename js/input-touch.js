/*
 * Эмулятор Mega Drive / Genesis (MDJS) — сенсорные кнопки и «скользящая» крестовина
 * Автор: Alexander Orel
 *
 * Важно для Firefox:
 *  - не используем setPointerCapture + lostpointercapture (в FF часто сбрасывает
 *    нажатие сразу после pointerdown — кнопка «мигает», игра не успевает увидеть);
 *  - pointerup слушаем на window, чтобы отпускание вне кнопки тоже снимало hold;
 *  - не дублируем pointer + mouse (иначе двойной press/release).
 */
(function (MD) {
"use strict";
const $ = MD.$, touch = MD.touch;
const TB = {
  up: 1, down: 2, left: 4, right: 8,
  b: 0x10, c: 0x20, a: 0x40, start: 0x80,
  x: 0x100, y: 0x200, z: 0x400, mode: 0x800
};
// pointerId/token -> bitmask
const held = new Map();
// pointerId -> element (для снятия .on)
const heldEl = new Map();

function recompute() {
  let v = 0;
  for (const m of held.values()) if (m) v |= m;
  touch.v = v | 0;
  window.__touch = touch.v;
}

function press(token, mask, el) {
  if (!mask) return;
  held.set(token, mask);
  if (el) {
    heldEl.set(token, el);
    el.classList.add('on');
  }
  recompute();
  // сразу проталкиваем pad в эмулятор (не ждём следующего rAF)
  try { if (typeof MD.updatePad === 'function') MD.updatePad(); } catch (_) {}
}

function release(token) {
  held.delete(token);
  const el = heldEl.get(token);
  if (el) {
    heldEl.delete(token);
    // снять .on, только если эту маску больше никто не держит
    const m = TB[el.dataset && el.dataset.k];
    let still = false;
    if (m) for (const hv of held.values()) if (hv === m) { still = true; break; }
    if (!still) el.classList.remove('on');
  }
  recompute();
  try { if (typeof MD.updatePad === 'function') MD.updatePad(); } catch (_) {}
}

function releaseAll() {
  for (const el of heldEl.values()) el.classList.remove('on');
  held.clear();
  heldEl.clear();
  recompute();
  try { if (typeof MD.updatePad === 'function') MD.updatePad(); } catch (_) {}
}

const root = $('touch');
if (root) {
  function btnFrom(target) {
    const el = target && target.closest ? target.closest('[data-k]') : null;
    return el && root.contains(el) ? el : null;
  }

  // ---- Pointer Events (основной путь: мышь, тач, перо)
  root.addEventListener('pointerdown', e => {
    const el = btnFrom(e.target);
    if (!el) return;
    // только primary button для мыши
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    press(e.pointerId, TB[el.dataset.k], el);
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
  }, { passive: false });

  // Отпускание — на window, иначе pointerup вне кнопки «теряется»
  function onPointerUp(e) {
    if (!held.has(e.pointerId)) return;
    e.preventDefault();
    release(e.pointerId);
  }
  window.addEventListener('pointerup', onPointerUp, { passive: false });
  window.addEventListener('pointercancel', onPointerUp, { passive: false });

  // ---- Fallback: чистый touch (старые WebView), если pointer не пришёл
  // На современных браузерах pointerdown уже обработал — проверяем held
  root.addEventListener('touchstart', e => {
    // не preventDefault здесь глобально — делаем точечно
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const el = btnFrom(document.elementFromPoint(t.clientX, t.clientY) || e.target);
      if (!el) continue;
      const token = 't' + t.identifier;
      if (held.has(token) || held.has(t.identifier)) continue; // уже через pointer
      e.preventDefault();
      press(token, TB[el.dataset.k], el);
    }
  }, { passive: false });

  window.addEventListener('touchend', e => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const token = 't' + e.changedTouches[i].identifier;
      if (held.has(token)) release(token);
    }
  }, { passive: false });
  window.addEventListener('touchcancel', e => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const token = 't' + e.changedTouches[i].identifier;
      if (held.has(token)) release(token);
    }
  }, { passive: false });

  // ---- Fallback: mouse only если браузер БЕЗ PointerEvent
  if (!window.PointerEvent) {
    root.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      const el = btnFrom(e.target);
      if (!el) return;
      e.preventDefault();
      press('mouse', TB[el.dataset.k], el);
    });
    window.addEventListener('mouseup', () => { if (held.has('mouse')) release('mouse'); });
  }

  root.addEventListener('contextmenu', e => e.preventDefault());
  // если вкладка теряет фокус — отпустить всё
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
}

if (matchMedia('(pointer: coarse)').matches) {
  const t = $('touch'); if (t) t.hidden = false;
}
const tt = $('tt');
if (tt) tt.onclick = () => { const t = $('touch'); if (t) t.hidden = !t.hidden; };

// ---- запрет контекстного меню / выделения в игровой зоне
for (const id of ['stage', 'touch', 'screen', 'fsbar', 'ctl']) {
  const el = $(id); if (!el) continue;
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('selectstart', e => e.preventDefault());
  el.addEventListener('dragstart', e => e.preventDefault());
}
// Блокируем pinch-zoom / жесты на stage, но НЕ глотаем все touch на кнопках
for (const id of ['stage', 'screen']) {
  const el = $(id); if (!el) continue;
  el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}
document.addEventListener('gesturestart', e => e.preventDefault());

// ---- скользящая крестовина
(() => {
  const dp = document.querySelector('#touch .dp'); if (!dp) return;
  const arrows = {
    up: dp.querySelector('[data-d=up]'),
    down: dp.querySelector('[data-d=down]'),
    left: dp.querySelector('[data-d=left]'),
    right: dp.querySelector('[data-d=right]')
  };
  let pid = null;

  function dir(e) {
    const r = dp.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len < r.width * 0.12) return 0;
    const c = dx / len, s = dy / len, T = 0.38;
    return (s < -T ? 1 : 0) | (s > T ? 2 : 0) | (c < -T ? 4 : 0) | (c > T ? 8 : 0);
  }
  function apply(m) {
    held.set('dp', m);
    recompute();
    try { if (typeof MD.updatePad === 'function') MD.updatePad(); } catch (_) {}
    arrows.up.classList.toggle('on', !!(m & 1));
    arrows.down.classList.toggle('on', !!(m & 2));
    arrows.left.classList.toggle('on', !!(m & 4));
    arrows.right.classList.toggle('on', !!(m & 8));
  }
  function clearDp() {
    pid = null;
    held.delete('dp');
    recompute();
    try { if (typeof MD.updatePad === 'function') MD.updatePad(); } catch (_) {}
    for (const a of Object.values(arrows)) if (a) a.classList.remove('on');
  }

  dp.addEventListener('pointerdown', e => {
    if (pid !== null) return;
    e.preventDefault();
    e.stopPropagation();
    pid = e.pointerId;
    apply(dir(e));
    if (navigator.vibrate) try { navigator.vibrate(6); } catch (_) {}
  }, { passive: false });

  window.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    apply(dir(e));
  }, { passive: false });

  window.addEventListener('pointerup', e => {
    if (e.pointerId !== pid) return;
    clearDp();
  });
  window.addEventListener('pointercancel', e => {
    if (e.pointerId !== pid) return;
    clearDp();
  });
})();
})(window.MD = window.MD || {});
