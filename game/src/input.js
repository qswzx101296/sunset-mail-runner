// input.js — keyboard and mouse together: arrows/WASD bank and pitch, the mouse
// leans the plane toward the pointer, wheel and Shift/Ctrl work the throttle.

import { clamp } from './world.js';

export function createInput(canvas, onAction) {
  const keys = new Set();
  const input = {
    keys, mouseX: 0, mouseY: 0, mouseSeen: false, wheelThrottle: 0,
    read() {
      let bank = 0, pitch = 0, throttleDelta = this.wheelThrottle;
      this.wheelThrottle = 0;
      if (keys.has('arrowleft') || keys.has('a')) bank -= 1;
      if (keys.has('arrowright') || keys.has('d')) bank += 1;
      if (keys.has('arrowup') || keys.has('w')) pitch += 1;
      if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
      if (keys.has('shift')) throttleDelta += 1;
      if (keys.has('control') || keys.has('c')) throttleDelta -= 1;
      if (bank === 0 && this.mouseSeen) bank = clamp(this.mouseX * 1.5, -1, 1);
      if (pitch === 0 && this.mouseSeen) pitch = clamp(-this.mouseY * 1.35, -1, 1);
      return { bank, pitch, throttleDelta };
    },
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) {
      if (k === 'enter' || k === ' ') onAction('confirm');
      else if (k === 'p' || k === 'escape') onAction('pause');
      else if (k === 'h') onAction('help');
      else if (k === 'm') onAction('mute');
      else if (k === 'r') onAction('restart');
      else if (k === '1' || k === '2' || k === '3') onAction('route' + k);
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    input.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    input.mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    input.mouseSeen = true;
  });
  canvas.addEventListener('pointerdown', () => onAction('confirm'));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheelThrottle = clamp(input.wheelThrottle - Math.sign(e.deltaY) * 0.9, -1.4, 1.4);
  }, { passive: false });
  return input;
}
