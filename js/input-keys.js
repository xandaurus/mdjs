/*
 * Эмулятор Mega Drive / Genesis (MDJS) — клавиатура и геймпад
 * Автор: Alexander Orel
 */
(function (MD) {
"use strict";
const S = MD.S;
// bits: 0U 1D 2L 3R 4B 5C 6A 7START 8X 9Y 10Z 11MODE
// Клавиши: Z/X/C = A/B/C (как раньше); A/S/D = X/Y/Z; Q = Mode
const KEYS = { ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3, KeyX: 4, KeyC: 5, KeyZ: 6, Enter: 7, KeyA: 8, KeyS: 9, KeyD: 10, KeyQ: 11 };
const keys = new Set();
addEventListener('keydown', e => {
  if (e.code === 'F5') { e.preventDefault(); MD.act.doSave(); }
  if (e.code === 'F8') { e.preventDefault(); MD.act.doLoad(); }
  if (e.code === 'KeyP') MD.act.togglePause();
  if (e.code in KEYS) { keys.add(e.code); e.preventDefault(); }
  if (e.code === 'KeyM') MD.act.toggleMute();
});
addEventListener('keyup', e => { if (e.code in KEYS) { keys.delete(e.code); e.preventDefault(); } });
MD.updatePad = function updatePad() {
  let v = 0; for (const k of keys) v |= 1 << KEYS[k];
  try { const gp = (navigator.getGamepads && [...navigator.getGamepads()].find(p => p)); if (gp) { const b = i => gp.buttons[i] && gp.buttons[i].pressed;
    if (b(12) || gp.axes[1] < -0.5) v |= 1; if (b(13) || gp.axes[1] > 0.5) v |= 2; if (b(14) || gp.axes[0] < -0.5) v |= 4; if (b(15) || gp.axes[0] > 0.5) v |= 8;
    // Standard Gamepad: 0=A/B-like, 1=B, 2=X, 3=Y, 4/5=L/R shoulders, 8=select, 9=start
    if (b(2)) v |= 0x40; if (b(0)) v |= 0x10; if (b(1)) v |= 0x20; if (b(9)) v |= 0x80;
    if (b(3)) v |= 0x100; if (b(4)) v |= 0x200; if (b(5)) v |= 0x400; if (b(8)) v |= 0x800;
  } } catch (e) {}
  if (S.g) S.g.pad[0] = v | (MD.touch.v || 0);
};
})(window.MD = window.MD || {});
