// main.js — Sunset Mail Runner: game state, the route loop, scoring and screens.
// Fly the evening post through glowing rings over coastal villages, then land.

import { makeCourse, ROUTES, clamp } from './world.js';
import { createPlane, stepFlight, landingGrade } from './flight.js';
import { createInput } from './input.js';
import { SoundEngine } from './audio.js';
import {
  makeCamera, drawSky, drawGround, drawScenery, drawClouds,
  drawRings, drawRunway, drawPlane, drawParticles, project,
} from './render.js';
import { drawTopHud, drawPanel, drawBanner, drawTitle, drawEndScreen, drawOverlay } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const sound = new SoundEngine();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let W = 1280, H = 720, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize);
resize();

const state = {
  mode: 'title', // title | playing | paused | help | won | crashed | timeout
  routeIndex: 0, course: null, plane: null,
  score: 0, delivered: 0, nextIndex: 0, time: 0, timeLeft: 170,
  banner: null, particles: [], grade: 0, best: 0, helpFrom: 'title',
};
try { state.best = Number(localStorage.getItem('sunset-mail-best') || 0); } catch { state.best = 0; }

function banner(text, colour = '#ffe9b0', seconds = 2.4) {
  state.banner = { text, colour, until: state.time + seconds };
  status.textContent = text;
}

function startRoute(routeIndex, mode = 'playing') {
  state.routeIndex = clamp(routeIndex, 0, ROUTES.length - 1);
  state.course = makeCourse(state.routeIndex);
  state.plane = createPlane(state.course.route);
  state.score = 0; state.delivered = 0; state.nextIndex = 0;
  state.timeLeft = 175 - state.routeIndex * 12;
  state.particles = []; state.banner = null; state.grade = 0;
  state.mode = mode;
}

function burst(x, y, colour, n = 42) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 260;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      r: 2 + Math.random() * 4, life: 0.9 + Math.random() * 0.5, colour,
    });
  }
}

function finishRoute(won) {
  state.mode = won ? 'won' : state.plane.crashed ? 'crashed' : 'timeout';
  if (won) {
    state.grade = landingGrade(state.plane, state.course);
    state.score += state.grade * 5 + Math.round(state.plane.fuel) * 4 + Math.round(state.timeLeft) * 3;
    if (state.delivered === state.course.rings.length) state.score += 600;
    sound.fanfare();
  }
  if (state.score > state.best) {
    state.best = state.score;
    try { localStorage.setItem('sunset-mail-best', String(state.best)); } catch { /* private mode */ }
  }
  status.textContent = won ? 'Mail delivered. Route complete.' : 'Route over.';
}

function checkRings(prevS) {
  const { plane, course } = state;
  while (state.nextIndex < course.rings.length) {
    const ring = course.rings[state.nextIndex];
    if (!(prevS < ring.s && plane.s >= ring.s)) break;
    const off = Math.hypot(plane.x - ring.x, plane.y - ring.y);
    if (off <= ring.r) {
      const perfect = off <= 6.5;
      ring.state = 'delivered'; state.delivered++;
      const points = perfect ? 500 : 250;
      state.score += points;
      banner(perfect ? `Dead centre over ${ring.village}! +${points}` : `${ring.village} mail away! +${points}`,
        perfect ? '#7fe08a' : '#ffe9b0');
      sound.chime(perfect);
      burst(W / 2, H * 0.42, perfect ? '#7fe08a' : '#ffc93f');
    } else {
      ring.state = 'missed';
      banner(`${ring.village} missed — the sack stays aboard`, '#ff9a7a');
      sound.miss();
    }
    state.nextIndex++;
    if (state.nextIndex === course.rings.length) {
      setTimeout(() => { if (state.mode === 'playing') banner('All villages done — land on runway 09', '#9ad8ff', 3.2); }, 2600);
    }
  }
}

function update(dt) {
  state.time += dt;
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.life -= dt * 0.8;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.mode !== 'playing' || shot) return;

  state.timeLeft -= dt;
  if (state.timeLeft <= 0) { finishRoute(false); return; }
  const prevS = state.plane.s;
  const events = stepFlight(state.plane, input.read(), dt, state.course, state.time);
  checkRings(prevS);
  for (const event of events) {
    if (event === 'stall') { banner('STALL — nose down, throttle up!', '#ff7a5c', 1.8); sound.stallHorn(); }
    if (event === 'fuel-empty') banner('Tanks dry — glide her home', '#ff9a7a', 3);
    if (event === 'bounce') { banner('Too fast — she bounces! Go around', '#ffb35c', 2.2); sound.thud(false); }
    if (event === 'landed') { sound.thud(false); finishRoute(true); }
    if (event === 'crashed') { sound.thud(true); burst(W / 2, H * 0.62, '#ff9a5c', 70); finishRoute(false); }
  }
  sound.update(state.plane, true);
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { plane, course } = state;
  const cam = makeCamera(plane, W, H);
  ctx.save();
  // The whole world leans a little against the bank; the panel stays level.
  ctx.translate(W / 2, H * 0.45);
  ctx.rotate(-plane.bank * 0.16);
  ctx.translate(-W / 2, -H * 0.45);
  drawSky(ctx, cam, course, plane, state.time);
  drawGround(ctx, cam, course, plane, state.time);
  drawRunway(ctx, cam, course, plane, state.time, state.nextIndex >= course.rings.length);
  drawScenery(ctx, cam, course, plane, state.time);
  drawRings(ctx, cam, course, plane, state.time, state.nextIndex);
  drawClouds(ctx, cam, course, plane);
  ctx.restore();
  drawPlane(ctx, cam, plane, state.time);
  drawParticles(ctx, state.particles);
  if (state.mode !== 'title') {
    drawTopHud(ctx, W, state);
    drawPanel(ctx, W, H, plane, state.time);
  }
  drawBanner(ctx, W, H, state.banner, state.time);
  if (state.mode === 'title') drawTitle(ctx, W, H, state);
  if (state.mode === 'paused') drawOverlay(ctx, W, H, 'pause');
  if (state.mode === 'help') drawOverlay(ctx, W, H, 'help');
  if (['won', 'crashed', 'timeout'].includes(state.mode)) drawEndScreen(ctx, W, H, state);
}

const input = createInput(canvas, (action) => {
  if (shot) return;
  sound.start();
  if (action === 'mute') { sound.muted = !sound.muted; banner(sound.muted ? 'Sound off' : 'Sound on', '#cbb8e8', 1.4); return; }
  if (action.startsWith('route') && state.mode === 'title') {
    startRoute(Number(action.slice(5)) - 1, 'title'); return;
  }
  if (action === 'pause') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
    return;
  }
  if (action === 'help') {
    if (state.mode === 'help') state.mode = state.helpFrom;
    else { state.helpFrom = state.mode; state.mode = 'help'; }
    return;
  }
  if (action === 'restart' && state.mode !== 'title') { startRoute(state.routeIndex); banner(state.course.route.name, '#9ad8ff'); return; }
  if (action === 'confirm') {
    if (state.mode === 'title') { startRoute(state.routeIndex); banner(`${state.course.route.name} — first ring ahead`, '#9ad8ff', 3); }
    else if (state.mode === 'won') {
      startRoute((state.routeIndex + 1) % ROUTES.length);
      banner(state.course.route.name, '#9ad8ff', 3);
    } else if (state.mode === 'crashed' || state.mode === 'timeout') startRoute(state.routeIndex);
    else if (state.mode === 'paused') state.mode = 'playing';
    else if (state.mode === 'help') state.mode = state.helpFrom;
  }
});

// Deterministic staging for the entry screenshots: real renders of the real game,
// parked at four moments of a route. ?shot=1..4
function stageShot(n) {
  startRoute(n === 2 ? 1 : 0, 'playing');
  const { plane, course } = state;
  if (n === 1) {           // chase view, gold ring ahead over the coast
    const ring = course.rings[2];
    plane.s = ring.s - 165; plane.x = ring.x - 14; plane.y = ring.y + 4;
    plane.bank = 0.16; plane.speed = 44; plane.throttle = 0.72; plane.fuel = 78;
    course.rings[0].state = 'delivered'; course.rings[1].state = 'delivered';
    state.delivered = 2; state.nextIndex = 2; state.score = 750; state.timeLeft = 118;
  } else if (n === 2) {    // low pass over a village at dusk, ring close
    const ring = course.rings[3];
    plane.s = ring.s - 105; plane.x = ring.x + 10; plane.y = ring.y - 6;
    plane.bank = -0.24; plane.speed = 39; plane.throttle = 0.58; plane.fuel = 54;
    for (let i = 0; i < 3; i++) course.rings[i].state = 'delivered';
    state.delivered = 3; state.nextIndex = 3; state.score = 1250; state.timeLeft = 86;
  } else if (n === 3) {    // final approach, lit runway ahead
    plane.s = course.runwayS - 185; plane.x = 6; plane.y = 21;
    plane.bank = -0.07; plane.pitch = -0.06; plane.speed = 31; plane.throttle = 0.34; plane.fuel = 31;
    for (const ring of course.rings) ring.state = 'delivered';
    state.delivered = course.rings.length; state.nextIndex = course.rings.length;
    state.score = 2750; state.timeLeft = 44;
  } else {                 // title over the coast
    state.mode = 'title';
    plane.s = 30; plane.x = -24; plane.y = 68; plane.bank = 0.12; plane.speed = 42;
  }
  state.time = 4.2;
}

if (shot) stageShot(clamp(Number(shot) || 1, 1, 4));
else startRoute(0, 'title');

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for local play-testing in the console.
window.sunsetMail = { state, startRoute, project };
