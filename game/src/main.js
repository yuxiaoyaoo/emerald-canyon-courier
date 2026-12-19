// Emerald Canyon Courier — game loop, screens and screenshot scenes.
// Fly the mail down a river canyon: thread nine glowing rings, drop a
// parcel over the village pad, and land on the home strip as night falls.

import { KEYS_HELP } from './config.js';
import { buildRings, buildVillage, buildClouds, buildBalloons, riverCentreX, PARCEL_PAD } from './world.js';
import { createFlightState, stepFlight, dropParcel, clamp } from './flight-model.js';
import { drawScene, roundRect } from './render-scene.js';
import { drawHud, drawCockpit, formatTime } from './render-hud.js';
import { FlightControls } from './input.js';
import { CourierAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const world = {
  houses: buildVillage(),
  clouds: buildClouds(),
  balloons: buildBalloons(),
};
const audio = new CourierAudio();

let state = createFlightState(buildRings());
let screen = 'title';            // title | flying | paused | finished
let cameraMode = 'chase';        // chase | cockpit
let skyOverride = null;
let startedAt = performance.now();
let lastFrame = performance.now();
let titleClock = 0;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  document.body.classList.add('shot-mode');
  setupShotScene(shot);
}
if (params.get('demo') === '1') {
  screen = 'flying';
  state.autopilot = true;
}

const controls = new FlightControls(canvas, {
  onFirstInput: () => audio.ensureStarted(),
  onDropParcel: () => {
    if (screen === 'flying') {
      const events = [];
      dropParcel(state, events);
      events.forEach(e => audio.playEvent(e));
    }
  },
  onToggleCamera: () => {
    cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
  },
  onTogglePause: () => {
    if (screen === 'flying') screen = 'paused';
    else if (screen === 'paused') screen = 'flying';
  },
  onRestart: () => restart(),
  onToggleMute: () => audio.toggleMute(),
  onConfirm: () => {
    if (screen === 'title') startRoute();
    else if (screen === 'finished') restart();
  },
});
canvas.addEventListener('pointerdown', () => {
  if (screen === 'title') startRoute();
  else if (screen === 'finished') restart();
});

function restart() {
  state = createFlightState(buildRings());
  screen = 'flying';
  skyOverride = null;
  startedAt = performance.now();
}

function startRoute() {
  restart();
  audio.ensureStarted();
}

function skyForRoute() {
  if (skyOverride) return skyOverride;
  if (state.z > 7800) return 'night';
  if (state.z > 4500) return 'dusk';
  return 'day';
}

// A gentle autopilot: it flies the title-screen backdrop and the demo mode,
// steering for the next ring, then the pad, then the strip.
function autopilotControls() {
  let target = state.rings.find(r => r.state === 'next');
  if (!target && state.parcel.aboard) target = { x: PARCEL_PAD.x, y: 235, z: PARCEL_PAD.z };
  if (!target) {
    // Glide slope to the strip: height proportional to distance remaining.
    const glideY = Math.max(8, (8580 - state.z) * 0.11 + 8);
    target = { x: riverCentreX(8200), y: glideY, z: 8580 };
  }
  const desiredHeading = Math.atan2(target.x - state.x, Math.max(60, target.z - state.z));
  const roll = clamp((desiredHeading - state.heading) * 2.4, -1, 1);
  const pitch = clamp((target.y - state.y) / 55, -1, 1);
  const onApproach = !state.parcel.aboard && !state.rings.some(r => r.state === 'next');
  const targetSpeed = onApproach ? 50 : 80;
  const throttleDelta = state.speed < targetSpeed - 4 ? 0.7
    : state.speed > targetSpeed + 4 ? -0.7 : 0;
  if (state.parcel.aboard && !state.rings.some(r => r.state === 'next')) {
    const lead = PARCEL_PAD.z - state.z;
    if (lead > 130 && lead < 200 && Math.abs(state.x - PARCEL_PAD.x) < 60) {
      const events = [];
      dropParcel(state, events);
    }
  }
  return { roll, pitch, throttleDelta };
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = (now - startedAt) / 1000 + titleClock;

  if ((screen === 'flying' || screen === 'title') && !state.frozen) {
    const input = screen === 'title' || state.autopilot
      ? autopilotControls()
      : controls.read();
    const events = [];
    stepFlight(state, input, dt, events);
    events.forEach(e => audio.playEvent(e));
    audio.update(state);
    if (state.finished && screen === 'flying') screen = 'finished';
    if (state.finished && screen === 'title') {
      // The backdrop plane landed or crashed: quietly start a fresh route.
      state = createFlightState(buildRings());
      titleClock = time;
      startedAt = now;
    }
  }

  drawScene(ctx, W, H, state, world, time, skyForRoute(), cameraMode);
  if (cameraMode === 'cockpit' && screen !== 'title') {
    drawCockpit(ctx, W, H, state, time);
    drawHud(ctx, W, H, state, time, 'cockpit');
  } else if (screen !== 'title') {
    drawHud(ctx, W, H, state, time, 'chase');
  }
  if (screen === 'title') drawTitleScreen(time);
  if (screen === 'paused') drawPausedScreen();
  if (screen === 'finished') drawFinishedScreen();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated smoke tests: the whole route can be flown by the
// autopilot and inspected without a human at the keys.
window.__courier = {
  get state() { return state; },
  get screen() { return screen; },
  start: startRoute,
  autopilot: () => { state.autopilot = true; screen = 'flying'; },
};

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,20,34,0.82)';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,181,46,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTitleScreen(time) {
  panel(W / 2 - 430, 86, 860, 548);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb52e';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText('✉  THE LAST MAIL RUN OF THE DAY  ✉', W / 2, 142);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.fillText('EMERALD CANYON', W / 2, 216);
  ctx.fillText('COURIER', W / 2, 290);
  ctx.fillStyle = '#cfe6f7';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('Thread 9 glowing rings · drop the parcel · land before dark', W / 2, 336);

  const colX = [W / 2 - 330, W / 2 + 40];
  KEYS_HELP.forEach(([key, action], i) => {
    const x = colX[i % 2];
    const y = 396 + Math.floor(i / 2) * 42;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb52e';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(key, x, y);
    ctx.fillStyle = '#eaf4ff';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText(action, x + 150, y);
  });

  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,213,110,${pulse})`;
  ctx.font = '900 31px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to take off', W / 2, 612);
}

function drawPausedScreen() {
  ctx.fillStyle = 'rgba(6,12,22,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 280, H / 2 - 130, 560, 260);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 34);
  ctx.fillStyle = '#cfe6f7';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('P to resume · R to restart · C for cockpit', W / 2, H / 2 + 22);
  ctx.fillText(`Score ${state.score} · Rings ${state.ringsCleared}/${state.rings.length} · ${formatTime(state.elapsed)}`,
    W / 2, H / 2 + 66);
}

function drawFinishedScreen() {
  ctx.fillStyle = 'rgba(6,12,22,0.45)';
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 360, 128, 720, 464);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.landed ? '#57e389' : '#ff9d5c';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(state.landed ? 'MAIL DELIVERED!' : 'ROUTE OVER', W / 2, 214);
  ctx.fillStyle = '#cfe6f7';
  ctx.font = '600 23px system-ui, sans-serif';
  ctx.fillText(state.message || '', W / 2, 258);

  const rows = [
    ['Rings threaded', `${state.ringsCleared} / ${state.rings.length}`],
    ['Parcel', state.parcel.delivered ? 'Delivered on the pad ✓'
      : state.parcel.missed ? 'Fetched from the meadow' : 'Still aboard'],
    ['Landing', state.landed ? 'On the home strip ✓' : 'Did not make the strip'],
    ['Hull remaining', Math.round(state.hull) + '%'],
    ['Route time', formatTime(state.elapsed)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 322 + i * 46;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(234,244,255,0.75)';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(label, W / 2 - 290, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(value, W / 2 + 290, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb52e';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('SCORE ' + state.score, W / 2, 322 + rows.length * 46 + 18);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = '700 23px system-ui, sans-serif';
  ctx.fillText('Press R or click to fly again', W / 2, 322 + rows.length * 46 + 58);
}

// Deterministic scenes for the entry screenshots: each one freezes a real
// moment of the route (the same renderer and HUD the player sees).
function setupShotScene(name) {
  screen = 'flying';
  state = createFlightState(buildRings());
  state.autopilot = false;
  if (name === 'cover') {
    // Late morning, banked toward ring 2 with the river below.
    const ring = state.rings[1];
    state.rings[0].state = 'cleared';
    state.rings[1].state = 'next';
    state.x = ring.x - 46;
    state.y = ring.y - 14;
    state.z = ring.z - 310;
    state.heading = 0.17;
    state.bank = 0.42;
    state.pitch = 0.1;
    state.speed = 79;
    state.throttle = 0.8;
    state.verticalSpeed = 6;
    state.score = 400;
    state.ringsCleared = 1;
    state.elapsed = 41;
    state.message = 'Ring threaded +250';
    state.messageUntil = 999;
    skyOverride = 'day';
  } else if (name === 'dusk') {
    const ring = state.rings[5];
    state.rings.forEach((r, i) => { r.state = i < 5 ? 'cleared' : i === 5 ? 'next' : 'waiting'; });
    state.x = ring.x + 44;
    state.y = ring.y + 26;
    state.z = ring.z - 340;
    state.heading = -0.14;
    state.bank = -0.52;
    state.pitch = -0.06;
    state.speed = 94;
    state.throttle = 0.92;
    state.verticalSpeed = -4;
    state.score = 2050;
    state.ringsCleared = 5;
    state.elapsed = 96;
    state.message = 'Dead centre! +400';
    state.messageUntil = 999;
    skyOverride = 'dusk';
  } else if (name === 'parcel') {
    state.rings.forEach((r, i) => { r.state = i < 8 ? 'cleared' : 'missed'; });
    state.x = PARCEL_PAD.x - 60;
    state.y = 248;
    state.z = PARCEL_PAD.z - 440;
    state.heading = 0.1;
    state.bank = 0.3;
    state.pitch = 0.04;
    state.speed = 64;
    state.throttle = 0.58;
    state.verticalSpeed = 2;
    state.score = 2950;
    state.ringsCleared = 8;
    state.elapsed = 138;
    state.parcel.aboard = false;
    state.parcel.falling = {
      x: PARCEL_PAD.x + 58, y: 202, z: PARCEL_PAD.z - 245,
      vx: 4, vy: -15, vz: 18,
    };
    state.message = 'Parcel away!';
    state.messageUntil = 999;
    skyOverride = 'dusk';
  } else if (name === 'night') {
    // Cockpit on final approach: lit strip ahead, gauges glowing.
    state.rings.forEach((r, i) => { r.state = i < 8 ? 'cleared' : 'missed'; });
    state.x = riverCentreX(8200) - 24;
    state.y = 96;
    state.z = 7760;
    state.heading = 0.05;
    state.bank = 0.09;
    state.pitch = -0.14;
    state.speed = 53;
    state.throttle = 0.34;
    state.verticalSpeed = -6;
    state.score = 3550;
    state.ringsCleared = 8;
    state.elapsed = 172;
    state.parcel.aboard = false;
    state.parcel.delivered = true;
    state.message = 'Final approach — strip in sight';
    state.messageUntil = 999;
    cameraMode = 'cockpit';
    skyOverride = 'night';
  }
  // Freeze the simulation for the photograph; rendering continues.
  state.frozen = true;
}
