// hud.js — the lit instrument panel and the heads-up readouts: altitude, speed
// and heading always on show, gauges with needles, warnings that light up.

import { clamp } from './world.js';
import { feet, headingText, knots, STALL_SPEED } from './flight.js';

function pill(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
}

export function drawTopHud(ctx, W, state) {
  const { plane, course, score, delivered, nextIndex, timeLeft } = state;
  ctx.save();
  pill(ctx, 14, 12, 430, 54, 'rgba(18,12,32,0.62)');
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const cells = [
    ['ALT', feet(plane) + ' ft'], ['SPD', knots(plane) + ' kt'], ['HDG', headingText(plane)],
  ];
  cells.forEach(([label, value], i) => {
    const x = 34 + i * 142;
    ctx.fillStyle = '#ffb35c'; ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(label, x, 28);
    ctx.fillStyle = '#fff6e0'; ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(value, x, 52);
  });
  // Score, mail and the dusk clock on the right.
  pill(ctx, W - 386, 12, 372, 54, 'rgba(18,12,32,0.62)');
  ctx.fillStyle = '#ffb35c'; ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('SCORE', W - 366, 28); ctx.fillText('MAIL', W - 238, 28); ctx.fillText('DUSK IN', W - 128, 28);
  ctx.fillStyle = '#fff6e0'; ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(String(score), W - 366, 52);
  ctx.fillText(`${delivered}/${course.rings.length}`, W - 238, 52);
  const mm = Math.floor(Math.max(0, timeLeft) / 60), ss = Math.floor(Math.max(0, timeLeft) % 60);
  ctx.fillStyle = timeLeft < 25 ? '#ff7a5c' : '#fff6e0';
  ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, W - 128, 52);

  // Objective line under the readouts, with a bearing arrow to the next ring.
  const target = nextIndex < course.rings.length ? course.rings[nextIndex] : null;
  const label = target
    ? `Deliver to ${target.village} — ring ${nextIndex + 1} of ${course.rings.length}, ${Math.max(0, Math.round(target.s - plane.s))} m`
    : `All mail away — land on runway 09, ${Math.max(0, Math.round(course.runwayS - plane.s))} m`;
  ctx.font = '700 17px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  pill(ctx, W / 2 - tw / 2 - 34, 76, tw + 68, 34, 'rgba(18,12,32,0.55)');
  const dx = target ? target.x - plane.x : course.runwayX - plane.x;
  const dy = target ? target.y - plane.y : -plane.y;
  const ang = Math.atan2(-dy, dx + 140);
  ctx.save();
  ctx.translate(W / 2 - tw / 2 - 16, 93); ctx.rotate(ang);
  ctx.fillStyle = '#ffc93f';
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center';
  ctx.fillText(label, W / 2 + 8, 94);
  ctx.restore();
}

function gauge(ctx, cx, cy, r, label, valueText, frac, colour, ticks = 9) {
  ctx.save();
  ctx.fillStyle = '#14101f';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2); ctx.stroke();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
  glow.addColorStop(0, 'rgba(255,190,100,0.20)'); glow.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < ticks; i++) {
    const a = Math.PI * 0.75 + (i / (ticks - 1)) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,240,210,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.shadowColor = colour; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 11), cy + Math.sin(na) * (r - 11)); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f6ead2';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb35c'; ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#fff6e0'; ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(valueText, cx, cy + r * 0.52 + 17);
  ctx.restore();
}

function artificialHorizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-plane.bank);
  const pitchPx = plane.pitch * r * 1.6;
  ctx.fillStyle = '#3a6ea8'; ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#fff6e0'; ctx.fillRect(-r * 1.5, pitchPx - 1.5, r * 3, 3);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffc93f'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.16, cy); ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.16, cy); ctx.lineTo(cx + r * 0.55, cy); ctx.stroke();
  ctx.fillStyle = '#ffb35c'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + r * 0.78);
  ctx.restore();
}

function warningLamp(ctx, x, y, label, lit, colour) {
  ctx.save();
  if (lit) { ctx.shadowColor = colour; ctx.shadowBlur = 14; }
  pill(ctx, x, y, 86, 24, lit ? colour : 'rgba(40,34,54,0.9)');
  ctx.shadowBlur = 0;
  ctx.fillStyle = lit ? '#1b1026' : 'rgba(246,234,210,0.45)';
  ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 43, y + 13);
  ctx.restore();
}

export function drawPanel(ctx, W, H, plane, time) {
  const panelH = 128, top = H - panelH;
  const grad = ctx.createLinearGradient(0, top, 0, H);
  grad.addColorStop(0, '#33263f'); grad.addColorStop(0.12, '#241a30'); grad.addColorStop(1, '#171020');
  ctx.fillStyle = grad; ctx.fillRect(0, top, W, panelH);
  ctx.fillStyle = '#c9a86a'; ctx.fillRect(0, top, W, 3);
  const cy = top + 62, r = 47;
  const cx0 = W / 2;
  gauge(ctx, cx0 - 330, cy, r, 'AIRSPEED kt', String(knots(plane)), plane.speed / 70,
    plane.stalled ? '#ff5a4e' : '#7fe08a');
  gauge(ctx, cx0 - 205, cy, r, 'ALTITUDE ft', String(feet(plane)), plane.y / 190, '#9ad8ff');
  artificialHorizon(ctx, cx0 - 78, cy, r, plane);
  gauge(ctx, cx0 + 52, cy, r, 'HEADING', headingText(plane), (plane.heading % 360) / 360, '#ffc93f', 12);
  gauge(ctx, cx0 + 178, cy, r, 'FUEL', Math.round(plane.fuel) + '%', plane.fuel / 100,
    plane.fuel < 22 ? '#ff5a4e' : '#ffb35c');
  gauge(ctx, cx0 + 304, cy, r, 'THROTTLE', Math.round(plane.throttle * 100) + '%', plane.throttle, '#e08aff');

  // Warning lamps: stall and low fuel flash, gear-down glows on final.
  const flash = Math.sin(time * 9) > -0.2;
  warningLamp(ctx, 22, top + 18, 'STALL', plane.stalled && flash, '#ff5a4e');
  warningLamp(ctx, 22, top + 52, 'LOW FUEL', plane.fuel < 22 && flash, '#ffb35c');
  warningLamp(ctx, 22, top + 86, 'MAIL OK', !plane.stalled && plane.fuel >= 22, '#7fe08a');
  const vsi = plane.vy * 196.85;
  ctx.fillStyle = '#ffb35c'; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('VERT SPEED', W - 24, top + 30);
  ctx.fillStyle = '#fff6e0'; ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(`${vsi >= 0 ? '+' : ''}${Math.round(vsi)} fpm`, W - 24, top + 56);
  ctx.fillStyle = '#ffb35c'; ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('AIRFRAME', W - 24, top + 84);
  ctx.fillStyle = plane.damage > 45 ? '#ff7a5c' : '#7fe08a'; ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(`${100 - Math.round(plane.damage)}%`, W - 24, top + 108);
}

export function drawBanner(ctx, W, H, banner, time) {
  if (!banner || time > banner.until) return;
  const left = banner.until - time;
  ctx.save();
  ctx.globalAlpha = clamp(left / 0.5, 0, 1);
  ctx.font = '800 34px system-ui, sans-serif'; ctx.textAlign = 'center';
  const tw = ctx.measureText(banner.text).width;
  pill(ctx, W / 2 - tw / 2 - 26, H * 0.24, tw + 52, 54, 'rgba(18,12,32,0.66)');
  ctx.fillStyle = banner.colour || '#ffe9b0';
  ctx.textBaseline = 'middle';
  ctx.fillText(banner.text, W / 2, H * 0.24 + 29);
  ctx.restore();
}

function centredLines(ctx, W, y, lines) {
  ctx.textAlign = 'center';
  for (const [text, size, colour, weight = 600, gap = 34] of lines) {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.fillStyle = colour;
    ctx.fillText(text, W / 2, y);
    y += gap;
  }
  return y;
}

export function drawTitle(ctx, W, H, state) {
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(16,8,30,0.62)'); shade.addColorStop(0.5, 'rgba(16,8,30,0.28)');
  shade.addColorStop(1, 'rgba(16,8,30,0.45)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffe9b0';
  ctx.font = '900 76px Georgia, serif';
  ctx.fillText('SUNSET MAIL RUNNER', W / 2, H * 0.20);
  ctx.shadowBlur = 0;
  centredLines(ctx, W, H * 0.20 + 46, [
    ['Fly the evening post over the Amber Coast — thread every glowing ring,', 21, '#fff6e0'],
    ['mind your fuel and your airspeed, then put her down on runway 09.', 21, '#fff6e0', 600, 52],
    [`${state.course.route.name}   ·   keys 1-3 pick a route`, 19, '#ffc93f', 800, 40],
    ['Mouse or ← → bank · ↑ ↓ climb and dive · Shift / Ctrl or wheel: throttle', 18, '#e8ddff'],
    ['P pause · H help · M mute · R restart', 17, '#cbb8e8', 600, 58],
  ]);
  const pulse = 0.93 + 0.07 * Math.sin(state.time * 3.4);
  ctx.globalAlpha = pulse;
  pill(ctx, W / 2 - 210, H * 0.78, 420, 56, '#c8433a');
  ctx.fillStyle = '#fff6e0'; ctx.font = '800 24px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText('CLICK OR PRESS ENTER TO FLY', W / 2, H * 0.78 + 29);
  ctx.restore();
}

export function drawEndScreen(ctx, W, H, state) {
  const { mode, score, delivered, course, grade, best } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(14,8,26,0.58)'; ctx.fillRect(0, 0, W, H);
  const won = mode === 'won';
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9b0' : '#ff9a7a';
  ctx.font = '900 62px Georgia, serif';
  ctx.fillText(won ? 'MAIL DELIVERED' : mode === 'crashed' ? 'DOWN IN THE FIELDS' : 'OUT OF DUSK', W / 2, H * 0.26);
  const lines = won
    ? [
      [`${delivered} of ${course.rings.length} villages got their post`, 24, '#fff6e0', 700, 44],
      [`Touchdown grade ${grade}/100 — ${grade > 82 ? 'butter-smooth' : grade > 60 ? 'a tidy arrival' : 'she will need the mechanic'}`, 21, '#e8ddff', 600, 42],
      [`Score ${score}   ·   best ${best}`, 26, '#ffc93f', 800, 60],
      ['Enter: next route · R: fly this route again', 19, '#cbb8e8'],
    ]
    : [
      [mode === 'crashed' ? 'The sacks are in the hedgerow, but the pilot walks away.' : 'Night fell before the last village. The mail waits for dawn.', 22, '#fff6e0', 600, 46],
      [`${delivered} of ${course.rings.length} deliveries made · score ${score}`, 24, '#ffc93f', 800, 60],
      ['Press R or Enter to try the route again', 19, '#cbb8e8'],
    ];
  centredLines(ctx, W, H * 0.26 + 58, lines);
  ctx.restore();
}

export function drawOverlay(ctx, W, H, kind) {
  ctx.save();
  ctx.fillStyle = 'rgba(14,8,26,0.62)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '900 48px Georgia, serif';
  ctx.fillText(kind === 'pause' ? 'PAUSED' : 'HOW TO FLY', W / 2, H * 0.22);
  const lines = kind === 'pause'
    ? [['The engine idles over the coast.', 21, '#fff6e0', 600, 52],
       ['P or Esc to resume · R to restart the route', 19, '#cbb8e8']]
    : [
      ['Bank with ← →, A/D or the mouse; climb and dive with ↑ ↓, W/S.', 20, '#fff6e0'],
      ['Throttle: Shift up, Ctrl down, or roll the mouse wheel.', 20, '#fff6e0'],
      ['Thread the gold ring over each village — dead centre pays double.', 20, '#fff6e0'],
      ['Too slow and the wing stalls: nose down, throttle up, regain speed.', 20, '#fff6e0'],
      ['Fuel burns with throttle. Gliding home beats walking home.', 20, '#fff6e0'],
      ['Land slow, level and centred on runway 09 to finish the route.', 20, '#fff6e0', 600, 54],
      ['H to close · M mute · 1-3 choose route on the title screen', 18, '#cbb8e8'],
    ];
  centredLines(ctx, W, H * 0.22 + 56, lines);
  ctx.restore();
}
