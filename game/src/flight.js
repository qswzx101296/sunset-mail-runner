// flight.js — the mail plane itself: throttle, lift, stall, wind, fuel and damage.
// Speeds are metres per second inside; the HUD shows knots and feet like a real panel.

import { clamp } from './world.js';

export const STALL_SPEED = 21;      // m/s, below this the wing lets go
export const MAX_SPEED = 64;
export const CEILING = 175;

export function createPlane(route) {
  return {
    x: 0, y: 58, s: 0,               // lateral metres, altitude metres, distance along route
    speed: 38, heading: 87,           // m/s, degrees (route runs roughly east)
    bank: 0, pitch: 0,                // radians; bank right positive, pitch up positive
    throttle: 0.62, fuel: route.fuel, damage: 0,
    vy: 0, stalled: false, prop: 0, shake: 0, landed: false, crashed: false,
  };
}

// input: {bank, pitch, throttleDelta} each roughly -1..1. Returns event names for sound/score.
export function stepFlight(plane, input, dt, course, time) {
  const events = [];
  if (plane.crashed || plane.landed) { plane.prop += dt * 2; return events; }

  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  // Bank and pitch ease toward what the pilot asks for; a slow wing answers sluggishly.
  const authority = clamp((plane.speed - 12) / 26, 0.25, 1);
  const wantBank = input.bank * 0.95;
  plane.bank += (wantBank - plane.bank) * Math.min(1, dt * 3.2 * authority);
  const wantPitch = input.pitch * 0.34;
  plane.pitch += (wantPitch - plane.pitch) * Math.min(1, dt * 2.6 * authority);

  // Thrust against drag and gravity along the flight path.
  const thrust = plane.throttle * 15.5;
  const drag = 0.0038 * plane.speed * plane.speed + Math.abs(plane.bank) * 1.6;
  plane.speed = clamp(plane.speed + (thrust - drag - Math.sin(plane.pitch) * 9.8) * dt, 8, MAX_SPEED);

  plane.stalled = plane.speed < STALL_SPEED;
  let vy = Math.sin(plane.pitch) * plane.speed;
  if (plane.stalled) {
    vy -= (STALL_SPEED - plane.speed) * 1.15;         // nose drops, altitude pours away
    plane.pitch += (-0.3 - plane.pitch) * dt * 1.8;
    plane.shake = Math.min(1, plane.shake + dt * 3);
    if (!plane._stallWarned) { events.push('stall'); plane._stallWarned = true; }
  } else {
    plane._stallWarned = false;
    plane.shake = Math.max(0, plane.shake - dt * 2.5);
  }
  plane.vy = vy;
  plane.y = clamp(plane.y + vy * dt, 0, CEILING);

  // Turning: banked lift swings the nose and drifts the plane sideways over the fields.
  const turnRate = Math.tan(plane.bank) * 14 * authority;
  plane.heading = (plane.heading + turnRate * dt + 360) % 360;
  const gust = course.route.wind * Math.sin(time * 0.7 + plane.s * 0.004) * 0.35;
  plane.x += (Math.sin(plane.bank) * plane.speed * 0.62 + gust) * dt;
  plane.x = clamp(plane.x, -185, 215);
  plane.s += plane.speed * Math.cos(plane.bank * 0.6) * dt;
  plane.prop += dt * (6 + plane.throttle * 46);
  plane.fuel = Math.max(0, plane.fuel - dt * (0.2 + plane.throttle * 0.72));

  // Ground contact: a gentle arrival on the runway is a landing, anything else hurts.
  if (plane.y <= 2.2) {
    const onRunway = plane.s > course.runwayS - 30 && plane.s < course.runwayS + course.runwayLen
      && Math.abs(plane.x - course.runwayX) < 15;
    const gentle = plane.vy > -6.5 && plane.speed < 40 && Math.abs(plane.bank) < 0.32;
    if (onRunway && gentle && plane.speed < 34) {
      plane.landed = true; plane.y = 1.2; events.push('landed');
    } else if (onRunway && plane.speed >= 34 && plane.vy > -7) {
      plane.y = 2.4; plane.pitch = Math.max(plane.pitch, 0.05); // bounce: too fast to settle
      plane.damage = clamp(plane.damage + 9, 0, 100); events.push('bounce');
    } else {
      plane.crashed = true; plane.y = 1.2;
      plane.damage = 100; events.push('crashed');
    }
  }
  if (plane.fuel <= 0 && !plane._fuelWarned) { events.push('fuel-empty'); plane._fuelWarned = true; }
  return events;
}

export function knots(plane) { return Math.round(plane.speed * 1.944); }
export function feet(plane) { return Math.round(plane.y * 3.281); }
export function headingText(plane) {
  return String(Math.round(plane.heading) % 360).padStart(3, '0') + '°';
}

// How good a touchdown was, for the debrief: 0..100.
export function landingGrade(plane, course) {
  const centre = 1 - Math.min(1, Math.abs(plane.x - course.runwayX) / 15);
  const soft = 1 - Math.min(1, Math.abs(plane.vy) / 6.5);
  const slow = 1 - Math.min(1, Math.max(0, plane.speed - 22) / 14);
  return Math.round((centre * 0.4 + soft * 0.35 + slow * 0.25) * 100);
}
