// The little courier plane: a forgiving arcade flight model with real
// consequences — stall, terrain, ring threading, parcel drop and landing.

import { WORLD, PLANE, SCORING } from './config.js';
import { terrainHeight, riverCentreX, PARCEL_PAD } from './world.js';

export function createFlightState(rings) {
  return {
    x: riverCentreX(0),
    y: WORLD.startAltitude,
    z: 0,
    heading: 0,          // radians, 0 = down-route (+z)
    bank: 0,
    pitch: 0,
    speed: WORLD.startSpeed,
    throttle: 0.62,
    verticalSpeed: 0,
    hull: 100,
    score: 0,
    rings,
    ringsCleared: 0,
    parcel: { aboard: true, falling: null, delivered: false, missed: false },
    landed: false,
    crashed: false,
    finished: false,
    elapsed: 0,
    shake: 0,
    message: '',
    messageUntil: 0,
    lastEvent: '',
  };
}

// Advance the plane one step. `controls` is {roll, pitch, throttleDelta}
// each in [-1, 1]; `events` collects strings the caller turns into sound.
export function stepFlight(state, controls, dt, events) {
  if (state.finished) return;
  state.elapsed += dt;

  // Bank and pitch ease toward the pilot's input, then self-level a little.
  const targetBank = controls.roll * PLANE.maxBank;
  state.bank += (targetBank - state.bank) * Math.min(1, dt * 3.2);
  const targetPitch = controls.pitch * PLANE.maxPitch;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 2.6);

  state.throttle = clamp(state.throttle + controls.throttleDelta * dt * 0.55, 0, 1);

  // Speed: throttle pushes, climbing bleeds, diving gains.
  const thrust = (state.throttle - 0.45) * 26;
  const gravityAlongPath = -Math.sin(state.pitch) * 34;
  const drag = (state.speed - PLANE.cruiseSpeed) * 0.16;
  state.speed = clamp(state.speed + (thrust + gravityAlongPath - drag) * dt,
    PLANE.minSpeed * 0.7, PLANE.maxSpeed);

  const stalled = state.speed < PLANE.stallSpeed;
  if (stalled) events.push('stall');

  // Heading follows bank; a stalled wing barely turns.
  const turnAuthority = stalled ? 0.25 : 1;
  state.heading += Math.sin(state.bank) * PLANE.turnRate * turnAuthority * dt;
  state.heading = clamp(state.heading, -1.25, 1.25);

  const climb = Math.sin(state.pitch) * state.speed * 0.62
    - (stalled ? 13 : 0)
    + Math.cos(state.bank) * 1.5 - 1.5;
  state.verticalSpeed = climb;
  state.y += climb * dt;
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;
  state.y = Math.min(state.y, WORLD.ceiling);

  // Soft canyon walls: nudge back toward the valley instead of a hard stop.
  const centre = riverCentreX(state.z);
  if (Math.abs(state.x - centre) > 1150) {
    state.x = centre + Math.sign(state.x - centre) * 1150;
    state.heading *= 0.6;
    say(state, 'Canyon wall — turning back to the river');
  }

  checkRings(state, events);
  stepParcel(state, dt, events);
  checkGround(state, events);
  if (!state.finished && state.z > WORLD.routeLength + 500) {
    state.finished = true;
    say(state, 'Past the strip — the mail goes by road from here');
    events.push('overshot');
  }
  state.shake = Math.max(0, state.shake - dt * 2.4);
}

function checkRings(state, events) {
  for (const ring of state.rings) {
    if (ring.state !== 'next' && ring.state !== 'waiting') continue;
    if (state.z < ring.z) continue;
    // Crossed the ring plane this step: measure the miss distance.
    const dx = state.x - ring.x;
    const dy = state.y - ring.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= ring.radius) {
      ring.state = 'cleared';
      state.ringsCleared += 1;
      const centred = dist <= ring.radius * 0.38;
      state.score += SCORING.ringPoints + (centred ? SCORING.ringCentreBonus : 0);
      say(state, centred ? 'Dead centre! +' + (SCORING.ringPoints + SCORING.ringCentreBonus)
        : 'Ring threaded +' + SCORING.ringPoints);
      events.push(centred ? 'ring-centre' : 'ring');
    } else if (ring.state === 'next' || state.z > ring.z + 60) {
      ring.state = 'missed';
      say(state, 'Ring missed — the next one is lit');
      events.push('ring-missed');
    }
    promoteNextRing(state);
  }
}

function promoteNextRing(state) {
  if (state.rings.some(r => r.state === 'next')) return;
  const next = state.rings.find(r => r.state === 'waiting');
  if (next) next.state = 'next';
}

export function dropParcel(state, events) {
  if (!state.parcel.aboard || state.finished) return false;
  state.parcel.aboard = false;
  state.parcel.falling = {
    x: state.x, y: state.y - 4, z: state.z,
    vx: Math.sin(state.heading) * state.speed * 0.55,
    vz: Math.cos(state.heading) * state.speed * 0.55,
    vy: 0,
  };
  say(state, 'Parcel away!');
  events.push('parcel-drop');
  return true;
}

function stepParcel(state, dt, events) {
  const p = state.parcel.falling;
  if (!p) return;
  p.vy -= 22 * dt;
  p.vx *= (1 - dt * 0.28);          // the little parachute bites, gently
  p.vz *= (1 - dt * 0.28);
  if (p.vy < -16) p.vy = -16;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  const ground = terrainHeight(p.x, p.z);
  if (p.y <= ground + 2) {
    const dist = Math.hypot(p.x - PARCEL_PAD.x, p.z - PARCEL_PAD.z);
    if (dist <= PARCEL_PAD.radius) {
      state.parcel.delivered = true;
      const bonus = Math.round(SCORING.parcelPoints * (1 - dist / (PARCEL_PAD.radius * 1.6)));
      state.score += bonus;
      say(state, 'Parcel delivered +' + bonus);
      events.push('parcel-delivered');
    } else {
      state.parcel.missed = true;
      say(state, 'Parcel landed in the meadow — the village will fetch it');
      events.push('parcel-missed');
    }
    state.parcel.falling = null;
  }
}

function checkGround(state, events) {
  const ground = terrainHeight(state.x, state.z);
  const onStrip = state.z > WORLD.runwayStart && state.z < WORLD.runwayEnd
    && Math.abs(state.x - riverCentreX(WORLD.runwayStart)) < WORLD.runwayHalfWidth + 14;
  const clearance = state.y - ground;
  if (clearance > 3) return;

  if (onStrip && Math.abs(state.heading) < 0.35 && state.verticalSpeed > -11) {
    state.y = ground + 3;
    state.landed = true;
    state.finished = true;
    const smooth = state.verticalSpeed > -5 && Math.abs(state.bank) < 0.22;
    state.score += SCORING.landingPoints + (smooth ? SCORING.smoothLandingBonus : 0);
    state.score += Math.max(0, Math.round((300 - state.elapsed) * SCORING.timeBonusPerSecond));
    say(state, smooth ? 'Butter-smooth landing!' : 'Down safely on the strip');
    events.push('landed');
    return;
  }

  // Terrain strike: bounce off with hull damage unless it is a hard hit.
  const impact = -state.verticalSpeed + Math.max(0, state.speed - 80) * 0.4;
  if (impact > 24 || clearance < -14) {
    state.crashed = true;
    state.finished = true;
    say(state, 'Hard arrival in the canyon');
    events.push('crashed');
    return;
  }
  state.y = ground + 16;
  state.pitch = Math.max(state.pitch, 0.18);
  state.speed = Math.max(PLANE.minSpeed + 6, state.speed * 0.82);
  state.hull = Math.max(0, state.hull - 18);
  state.score = Math.max(0, state.score - SCORING.hullPenaltyPerHit);
  state.shake = 1;
  say(state, 'Scraped the hillside! Hull ' + state.hull + '%');
  events.push('scrape');
  if (state.hull <= 0) {
    state.crashed = true;
    state.finished = true;
  }
}

function say(state, text) {
  state.message = text;
  state.messageUntil = state.elapsed + 3.4;
  state.lastEvent = text;
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

// Heading in compass degrees for the HUD (route runs roughly north).
export function headingDegrees(state) {
  const deg = 355 + state.heading * 180 / Math.PI;
  return ((deg % 360) + 360) % 360;
}

// Which leg of the route the pilot is on, for the objective banner.
export function currentLeg(state) {
  if (state.rings.some(r => r.state === 'next' || r.state === 'waiting')) return 'rings';
  if (state.parcel.aboard || state.parcel.falling) return 'parcel';
  return 'landing';
}
