// render.js — the chase view: sunset sky, patchwork coast, villages, mail rings,
// the runway and the plane herself, all projected by hand on a 2D canvas.

import { clamp, hash2, lerp, riverX } from './world.js';

export function makeCamera(plane, W, H) {
  return {
    W, H, focal: H * 1.12,
    camX: plane.x * 0.8, camY: plane.y + 8,
    horizon: H * 0.415 - plane.pitch * H * 0.42,
  };
}

export function project(cam, plane, x, y, s) {
  const dz = s - plane.s;
  if (dz < 2) return null;
  const scale = cam.focal / dz;
  return {
    x: cam.W / 2 + (x - cam.camX) * scale,
    y: cam.horizon + (cam.camY - y) * scale,
    scale, dz,
  };
}

function quad(ctx, a, b, c, d, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
}

export function drawSky(ctx, cam, course, plane, time) {
  const { W, H, horizon } = cam;
  const route = course.route;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  grad.addColorStop(0, route.sky[0]); grad.addColorStop(0.45, route.sky[1]);
  grad.addColorStop(0.78, route.sky[2]); grad.addColorStop(1, route.sky[3]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, horizon + 62);

  // Stars come out on the lantern run.
  if (route.night > 0.2) {
    ctx.fillStyle = 'rgba(255,246,220,0.85)';
    for (let i = 0; i < 110; i++) {
      const sx = hash2(i, 77) * W, sy = hash2(i, 78) * horizon * 0.75;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.3 + i));
      ctx.globalAlpha = route.night * tw * 0.8;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // The sun (or moon) hangs over the sea, sliding as the heading swings.
  const sunX = W * 0.30 - (plane.heading - 87) * 3.2;
  const sunY = horizon - H * (0.16 - route.night * 0.07);
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.42);
  glow.addColorStop(0, route.night > 0.6 ? 'rgba(244,233,200,0.5)' : 'rgba(255,190,90,0.85)');
  glow.addColorStop(0.25, 'rgba(255,140,70,0.35)');
  glow.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, horizon + 62);
  ctx.fillStyle = route.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, route.night > 0.6 ? 26 : 40, 0, Math.PI * 2); ctx.fill();
  if (route.night > 0.6) { // crescent shadow
    ctx.fillStyle = route.sky[1];
    ctx.beginPath(); ctx.arc(sunX + 13, sunY - 7, 22, 0, Math.PI * 2); ctx.fill();
  }

  // Far headlands: two parallax ridges against the light.
  ridge(ctx, W, horizon, plane, 0.012, 46, 'rgba(74,38,84,0.75)', 5);
  ridge(ctx, W, horizon, plane, 0.03, 30, 'rgba(52,34,66,0.9)', 9);
}

function ridge(ctx, W, horizon, plane, parallax, amp, fill, seed) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(-20, horizon + 4);
  for (let x = -20; x <= W + 20; x += 26) {
    const n = hash2(Math.floor((x + plane.s * parallax * 40 + plane.x * parallax * 90) / 26), seed);
    const y = horizon - 4 - n * amp - Math.sin((x + plane.s * parallax * 30) * 0.008 + seed) * amp * 0.35;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 20, horizon + 4); ctx.closePath(); ctx.fill();
}

export function drawGround(ctx, cam, course, plane, time) {
  const route = course.route;
  // Perspective strips from far to near so nearer fields paint over farther ones.
  const strips = [];
  let dz = 7;
  while (dz < 1500) { const next = dz * 1.16 + 3.5; strips.push([dz, next]); dz = next; }
  for (let i = strips.length - 1; i >= 0; i--) {
    const [d1, d2] = strips[i];
    const s1 = plane.s + d1, s2 = plane.s + d2;
    const row = Math.floor(s1 / 62);
    for (let col = -7; col <= 7; col++) {
      const x1 = col * 62, x2 = x1 + 62;
      const a = project(cam, plane, x1, 0, s2), b = project(cam, plane, x2, 0, s2);
      const c = project(cam, plane, x2, 0, s1), d = project(cam, plane, x1, 0, s1);
      if (!a || !b || !c || !d) continue;
      let fill;
      if (x2 <= -186) {           // the sea, banded and glittering
        const band = Math.floor(s1 / 46) % 3;
        fill = route.sea[band];
        quad(ctx, a, b, c, d, fill);
        if (hash2(row, col) > 0.55 && d1 < 700) {
          ctx.fillStyle = 'rgba(255,205,130,0.5)';
          const gx = lerp(a.x, b.x, hash2(col, row)), gy = lerp(a.y, d.y, 0.5);
          ctx.fillRect(gx, gy, Math.max(2, d.scale * 7), 2);
        }
        continue;
      } else if (x1 < -186) fill = '#e8c98f';          // sand
      else if (Math.abs((x1 + x2) / 2 - riverX(s1)) < 26) fill = route.sea[2]; // river
      else fill = route.fields[Math.floor(hash2(row, col) * route.fields.length)];
      quad(ctx, a, b, c, d, fill);
      // Hedgerow shadow on each field's near edge gives the patchwork its stitching.
      if (x1 >= -186 && d1 < 520) {
        ctx.strokeStyle = 'rgba(30,50,26,0.35)'; ctx.lineWidth = Math.max(1, d.scale * 0.5);
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      }
    }
  }
  // Distance haze melts the far fields into the sunset.
  const haze = ctx.createLinearGradient(0, cam.horizon - 6, 0, cam.horizon + cam.H * 0.30);
  haze.addColorStop(0, route.fog); haze.addColorStop(1, 'rgba(255,150,90,0)');
  ctx.fillStyle = haze; ctx.fillRect(0, cam.horizon - 6, cam.W, cam.H * 0.32);
}

function drawHouse(ctx, cam, plane, house, night, time) {
  const base = project(cam, plane, house.x, 0, house.s);
  if (!base || base.dz > 950) return;
  const w = house.w * base.scale, h = house.h * base.scale;
  if (w < 2) return;
  const walls = ['#f2e3c8', '#e8cfae', '#d9b48f', '#f6ead2'][Math.floor(house.tone * 4)];
  ctx.fillStyle = walls;
  ctx.fillRect(base.x - w / 2, base.y - h, w, h);
  ctx.fillStyle = house.tone > 0.5 ? '#9c4632' : '#7c3a4a';   // tiled roof
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.62, base.y - h);
  ctx.lineTo(base.x, base.y - h - w * 0.34);
  ctx.lineTo(base.x + w * 0.62, base.y - h);
  ctx.closePath(); ctx.fill();
  if (w > 9) { // lit windows, brighter as night falls
    ctx.fillStyle = `rgba(255,${190 + Math.floor(night * 40)},90,${0.55 + night * 0.45})`;
    const ww = Math.max(2, w * 0.14), wh = Math.max(2, h * 0.2);
    ctx.fillRect(base.x - w * 0.3, base.y - h * 0.62, ww, wh);
    if (house.lit > 0.4) ctx.fillRect(base.x + w * 0.16, base.y - h * 0.62, ww, wh);
    if (house.lit > 0.75) ctx.fillRect(base.x - ww / 2, base.y - h * 0.34, ww, wh);
  }
}

function drawTree(ctx, cam, plane, tree) {
  const base = project(cam, plane, tree.x, 0, tree.s);
  if (!base || base.dz > 800) return;
  const h = tree.h * base.scale;
  if (h < 3) return;
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(base.x - h * 0.035, base.y - h * 0.35, h * 0.07, h * 0.35);
  ctx.fillStyle = tree.tone > 0.5 ? '#2f6b3a' : '#3c7a42';
  ctx.beginPath(); ctx.arc(base.x, base.y - h * 0.62, h * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,170,90,0.35)'; // sunset rim
  ctx.beginPath(); ctx.arc(base.x - h * 0.12, base.y - h * 0.72, h * 0.2, 0, Math.PI * 2); ctx.fill();
}

export function drawScenery(ctx, cam, course, plane, time) {
  const items = [];
  for (const h of course.houses) items.push({ s: h.s, draw: () => drawHouse(ctx, cam, plane, h, course.route.night, time) });
  for (const t of course.trees) items.push({ s: t.s, draw: () => drawTree(ctx, cam, plane, t) });
  items.push({ s: course.lighthouse.s, draw: () => drawLighthouse(ctx, cam, plane, course, time) });
  items.push({ s: course.windmill.s, draw: () => drawWindmill(ctx, cam, plane, course, time) });
  items.sort((a, b) => b.s - a.s);
  for (const item of items) if (item.s > plane.s + 4 && item.s < plane.s + 1000) item.draw();
}

function drawLighthouse(ctx, cam, plane, course, time) {
  const lh = course.lighthouse;
  const base = project(cam, plane, lh.x, 0, lh.s);
  if (!base || base.dz > 1100) return;
  const h = 44 * base.scale, w = 7 * base.scale;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#c8433a' : '#f6ead2';
    const y0 = base.y - (h / 5) * (i + 1), shrink = 1 - i * 0.09;
    ctx.fillRect(base.x - (w * shrink) / 2, y0, w * shrink, h / 5 + 1);
  }
  ctx.fillStyle = '#2c2438';
  ctx.fillRect(base.x - w * 0.34, base.y - h - w * 0.5, w * 0.68, w * 0.55);
  const beam = 0.5 + 0.5 * Math.sin(time * 1.1);
  ctx.fillStyle = `rgba(255,240,170,${0.55 + beam * 0.45})`;
  ctx.beginPath(); ctx.arc(base.x, base.y - h - w * 0.22, Math.max(2.5, w * 0.2), 0, Math.PI * 2); ctx.fill();
  const sweep = Math.sin(time * 0.55) * 0.7;
  const grad = ctx.createLinearGradient(base.x, base.y - h, base.x + Math.sin(sweep) * h * 3, base.y - h + Math.cos(sweep) * h * 0.4);
  grad.addColorStop(0, 'rgba(255,240,170,0.34)'); grad.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y - h - w * 0.22);
  ctx.lineTo(base.x + Math.sin(sweep) * h * 3, base.y - h - h * 0.28);
  ctx.lineTo(base.x + Math.sin(sweep) * h * 3, base.y - h + h * 0.35);
  ctx.closePath(); ctx.fill();
}

function drawWindmill(ctx, cam, plane, course, time) {
  const wm = course.windmill;
  const base = project(cam, plane, wm.x, 0, wm.s);
  if (!base || base.dz > 1000) return;
  const h = 30 * base.scale, w = 8 * base.scale;
  ctx.fillStyle = '#e8dcc2';
  ctx.beginPath();
  ctx.moveTo(base.x - w / 2, base.y); ctx.lineTo(base.x - w * 0.26, base.y - h);
  ctx.lineTo(base.x + w * 0.26, base.y - h); ctx.lineTo(base.x + w / 2, base.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7c3a4a';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.36, base.y - h); ctx.lineTo(base.x, base.y - h - w * 0.5);
  ctx.lineTo(base.x + w * 0.36, base.y - h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f6ead2'; ctx.lineWidth = Math.max(1.5, w * 0.07);
  for (let i = 0; i < 4; i++) {
    const a = time * 0.9 + i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - h - w * 0.1);
    ctx.lineTo(base.x + Math.cos(a) * h * 0.52, base.y - h - w * 0.1 + Math.sin(a) * h * 0.52);
    ctx.stroke();
  }
}

export function drawClouds(ctx, cam, course, plane) {
  for (const cloud of [...course.clouds].sort((a, b) => b.s - a.s)) {
    const p = project(cam, plane, cloud.x, cloud.y, cloud.s);
    if (!p || p.dz > 1600) continue;
    const w = cloud.w * p.scale * 0.55, h = w * 0.24;
    if (w < 14) continue;
    ctx.fillStyle = course.route.night > 0.6 ? 'rgba(70,70,120,0.55)' : 'rgba(255,190,160,0.6)';
    for (const [ox, oy, r] of [[-0.32, 0.1, 0.34], [0, -0.12, 0.46], [0.34, 0.08, 0.36], [0.05, 0.16, 0.4]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h * 2, r * w, r * h * 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,230,200,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - h * 0.35, w * 0.34, h * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// The glowing mail rings: the next one burns gold, the rest wait in teal.
export function drawRings(ctx, cam, course, plane, time, nextIndex) {
  for (let i = course.rings.length - 1; i >= 0; i--) {
    const ring = course.rings[i];
    if (ring.s < plane.s + 3) continue;
    const p = project(cam, plane, ring.x, ring.y, ring.s);
    if (!p || p.dz > 1400) continue;
    const r = ring.r * p.scale;
    if (r < 3) continue;
    const isNext = i === nextIndex;
    const pulse = 1 + Math.sin(time * 3.2) * 0.045;
    const colour = ring.state === 'delivered' ? '#7fe08a'
      : ring.state === 'missed' ? '#e05a4e'
      : isNext ? '#ffc93f' : 'rgba(90,220,210,0.75)';
    ctx.save();
    ctx.shadowColor = colour; ctx.shadowBlur = isNext ? 26 : 10;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse * 0.88, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Lanterns around the rim and a village name tag on the next ring.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + time * (isNext ? 0.7 : 0.15);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r * pulse, p.y + Math.sin(a) * r * pulse, Math.max(1.6, r * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
    if (isNext && r > 26) {
      ctx.font = `700 ${Math.max(13, r * 0.3)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,12,30,0.55)';
      const label = `${ring.village} mail`;
      const tw = ctx.measureText(label).width;
      ctx.beginPath(); ctx.roundRect(p.x - tw / 2 - 10, p.y - r - 34, tw + 20, 26, 13); ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(label, p.x, p.y - r - 16);
    }
  }
}

export function drawRunway(ctx, cam, course, plane, time, active) {
  const s0 = course.runwayS, s1 = s0 + course.runwayLen, half = 15;
  const corners = [
    project(cam, plane, -half, 0, s1), project(cam, plane, half, 0, s1),
    project(cam, plane, half, 0, s0), project(cam, plane, -half, 0, s0),
  ];
  if (corners.some((c) => !c)) return;
  quad(ctx, corners[0], corners[1], corners[2], corners[3], '#3a3f4a');
  // Centreline dashes and threshold bars, foreshortened by the projection.
  for (let s = s0 + 14; s < s1 - 8; s += 26) {
    const a = project(cam, plane, -0.7, 0, s + 12), b = project(cam, plane, 0.7, 0, s + 12);
    const c = project(cam, plane, 0.7, 0, s), d = project(cam, plane, -0.7, 0, s);
    if (a && b && c && d) quad(ctx, a, b, c, d, '#f6ead2');
  }
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = project(cam, plane, i * 3.6 - 1, 0, s0 + 16), b = project(cam, plane, i * 3.6 + 1, 0, s0 + 16);
    const c = project(cam, plane, i * 3.6 + 1, 0, s0 + 4), d = project(cam, plane, i * 3.6 - 1, 0, s0 + 4);
    if (a && b && c && d) quad(ctx, a, b, c, d, '#ffffff');
  }
  // Edge lights: a lit necklace guiding the final approach.
  for (let s = s0; s <= s1; s += 24) {
    for (const side of [-half - 2.5, half + 2.5]) {
      const p = project(cam, plane, side, 0.6, s);
      if (!p) continue;
      ctx.save();
      ctx.shadowColor = active ? '#ffd98a' : '#9ad8ff';
      ctx.shadowBlur = active ? 16 : 7;
      ctx.fillStyle = active ? '#ffe9b0' : '#cfeaff';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 0.55, 1.6, 6), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  if (active) {
    const p = project(cam, plane, 0, 26, s0);
    if (p && p.dz < 900) {
      ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,12,30,0.55)';
      ctx.beginPath(); ctx.roundRect(p.x - 92, p.y - 20, 184, 28, 14); ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText('LAND · runway 09 ahead', p.x, p.y);
    }
  }
}

// The plane herself, seen from behind and slightly above: cream fuselage, red
// wings, mail sacks in the open cockpit, propeller a translucent disc.
export function drawPlane(ctx, cam, plane, time) {
  const W = cam.W, H = cam.H;
  // Shadow racing over the fields below.
  const shadow = project(cam, plane, plane.x + 6, 0, plane.s + 30);
  if (shadow) {
    const sw = clamp(150 * (30 / Math.max(12, plane.y)), 26, 190);
    ctx.fillStyle = 'rgba(24,20,40,0.34)';
    ctx.beginPath();
    ctx.ellipse(clamp(shadow.x, 40, W - 40), Math.min(shadow.y, H - 130), sw, sw * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const cx = W / 2 + Math.sin(time * 2.1) * 2;
  const cy = H * 0.615 + Math.sin(time * 1.7) * 3 - plane.pitch * 26;
  const span = Math.min(W * 0.34, 430);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.85);
  if (plane.shake > 0) ctx.translate((Math.random() - 0.5) * plane.shake * 7, (Math.random() - 0.5) * plane.shake * 7);

  // Tailplane and fin, nearest the camera.
  ctx.fillStyle = '#b83a30';
  ctx.beginPath();
  ctx.moveTo(-span * 0.20, span * 0.115); ctx.lineTo(span * 0.20, span * 0.115);
  ctx.lineTo(span * 0.15, span * 0.165); ctx.lineTo(-span * 0.15, span * 0.165);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d84a3a';
  ctx.beginPath();
  ctx.moveTo(-span * 0.018, span * 0.13); ctx.lineTo(0, -span * 0.055);
  ctx.lineTo(span * 0.045, span * 0.13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6ead2';
  ctx.font = `800 ${span * 0.045}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('✉', span * 0.012, span * 0.075);

  // Main wing with cream tips and navigation lights.
  const wingY = -span * 0.015;
  const wingGrad = ctx.createLinearGradient(-span / 2, 0, span / 2, 0);
  wingGrad.addColorStop(0, '#a8322a'); wingGrad.addColorStop(0.5, '#e05240'); wingGrad.addColorStop(1, '#a8322a');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-span / 2, wingY + span * 0.028);
  ctx.quadraticCurveTo(-span * 0.2, wingY - span * 0.045, 0, wingY - span * 0.04);
  ctx.quadraticCurveTo(span * 0.2, wingY - span * 0.045, span / 2, wingY + span * 0.028);
  ctx.lineTo(span / 2, wingY + span * 0.062);
  ctx.quadraticCurveTo(0, wingY + span * 0.02, -span / 2, wingY + span * 0.062);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6ead2';
  ctx.fillRect(-span / 2, wingY + span * 0.026, span * 0.07, span * 0.036);
  ctx.fillRect(span / 2 - span * 0.07, wingY + span * 0.026, span * 0.07, span * 0.036);
  for (const [lx, colour] of [[-span / 2 + 4, '#ff4a4a'], [span / 2 - 4, '#4aff7a']]) {
    ctx.save(); ctx.shadowColor = colour; ctx.shadowBlur = 15; ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(lx, wingY + span * 0.045, 5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  // Wing struts.
  ctx.strokeStyle = 'rgba(60,36,30,0.8)'; ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * span * 0.05, span * 0.075);
    ctx.lineTo(side * span * 0.30, wingY + span * 0.05);
    ctx.stroke();
  }

  // Fuselage tapering to the tail, warm cream with a red cheatline.
  const bodyGrad = ctx.createLinearGradient(0, -span * 0.1, 0, span * 0.16);
  bodyGrad.addColorStop(0, '#fff3d9'); bodyGrad.addColorStop(0.55, '#f2ddba'); bodyGrad.addColorStop(1, '#d9b98c');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -span * 0.115);
  ctx.quadraticCurveTo(span * 0.075, -span * 0.06, span * 0.062, span * 0.02);
  ctx.quadraticCurveTo(span * 0.04, span * 0.11, span * 0.016, span * 0.155);
  ctx.lineTo(-span * 0.016, span * 0.155);
  ctx.quadraticCurveTo(-span * 0.04, span * 0.11, -span * 0.062, span * 0.02);
  ctx.quadraticCurveTo(-span * 0.075, -span * 0.06, 0, -span * 0.115);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8433a';
  ctx.fillRect(-span * 0.058, span * 0.028, span * 0.116, span * 0.016);

  // Open cockpit: pilot's scarf streaming, mail sacks piled behind.
  ctx.fillStyle = '#3a2a3a';
  ctx.beginPath(); ctx.ellipse(0, -span * 0.018, span * 0.045, span * 0.052, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a4a'; // mail sacks
  ctx.beginPath(); ctx.ellipse(-span * 0.026, span * 0.045, span * 0.032, span * 0.028, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(span * 0.028, span * 0.05, span * 0.03, span * 0.026, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c9a0'; // pilot helmet
  ctx.beginPath(); ctx.arc(0, -span * 0.035, span * 0.03, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6a4a2f';
  ctx.beginPath(); ctx.arc(0, -span * 0.042, span * 0.03, Math.PI, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e05240'; ctx.lineWidth = span * 0.016; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -span * 0.02);
  ctx.quadraticCurveTo(-plane.bank * span * 0.1 + Math.sin(time * 9) * 6, span * 0.05,
    -plane.bank * span * 0.16 + Math.sin(time * 11) * 9, span * 0.115);
  ctx.stroke();

  // Propeller disc and spinner at the nose, ahead of the wing.
  ctx.fillStyle = 'rgba(240,230,210,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -span * 0.118, span * 0.145, span * 0.028, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.55)'; ctx.lineWidth = 4;
  const pa = plane.prop;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * span * 0.14, -span * 0.118 + Math.sin(pa) * span * 0.026);
  ctx.lineTo(-Math.cos(pa) * span * 0.14, -span * 0.118 - Math.sin(pa) * span * 0.026);
  ctx.stroke();
  ctx.fillStyle = '#c8433a';
  ctx.beginPath(); ctx.ellipse(0, -span * 0.118, span * 0.02, span * 0.016, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
