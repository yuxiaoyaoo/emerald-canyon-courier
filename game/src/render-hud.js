// Flight instruments and mission readouts drawn over the scene:
// altitude and speed tapes, a heading compass, throttle and hull gauges,
// the objective banner, and the cockpit dashboard for the inside view.

import { LEGS, WORLD } from './config.js';
import { headingDegrees, currentLeg } from './flight-model.js';
import { roundRect } from './render-scene.js';

const PANEL = 'rgba(13,24,38,0.72)';
const INK = '#eaf4ff';
const ACCENT = '#ffb52e';

export function drawHud(ctx, w, h, state, time, mode = 'chase') {
  drawTopBar(ctx, w, state);
  drawAltitudeTape(ctx, w, h, state);
  drawSpeedTape(ctx, w, h, state);
  if (mode === 'cockpit') {
    // The dashboard carries the gauges; keep the compass above its rim.
    drawCompass(ctx, w, h * 0.795, state);
  } else {
    drawCompass(ctx, w, h, state);
    drawGauges(ctx, w, h, state);
    drawRouteProgress(ctx, w, h, state);
  }
  drawMessage(ctx, w, h, state);
  drawStallWarning(ctx, w, h, state, time);
}

function drawTopBar(ctx, w, state) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, 18, 16, w - 36, 58, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const leg = LEGS.find(l => l.id === currentLeg(state));
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('EMERALD CANYON COURIER', 38, 40);
  ctx.fillStyle = INK;
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText(objectiveText(state, leg), 38, 66);

  ctx.textAlign = 'right';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('SCORE', w - 38, 40);
  ctx.fillStyle = INK;
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(String(state.score), w - 38, 68);

  const ringsTotal = state.rings.length;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(234,244,255,0.75)';
  ctx.font = '600 16px system-ui, sans-serif';
  const parcel = state.parcel.delivered ? 'parcel ✓'
    : state.parcel.aboard ? 'parcel aboard'
    : state.parcel.falling ? 'parcel falling' : 'parcel dropped';
  ctx.fillText(`Rings ${state.ringsCleared}/${ringsTotal}   ·   ${parcel}   ·   ${formatTime(state.elapsed)}`,
    w / 2, 54);
}

function objectiveText(state, leg) {
  if (state.finished) return state.landed ? 'Route complete — mail delivered!' : 'Route over';
  if (leg.id === 'rings') {
    const next = state.rings.find(r => r.state === 'next');
    return next ? `Thread ring ${next.index + 1} of ${state.rings.length}` : leg.label;
  }
  if (leg.id === 'parcel') {
    return state.parcel.falling ? 'Parcel away — watch it drift'
      : 'Line up over the orange pad, then SPACE to drop';
  }
  return 'Final approach — land on the lit strip';
}

function tape(ctx, x, y, width, height, value, step, label, unit, colour) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, width, height, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.35)';
  ctx.stroke();
  const midY = y + height / 2;
  const pxPerUnit = height / (step * 6);
  ctx.save();
  roundRect(ctx, x, y, width, height, 12);
  ctx.clip();
  ctx.font = '600 14px system-ui, sans-serif';
  const firstTick = Math.floor((value - step * 3.4) / step) * step;
  for (let v = firstTick; v < value + step * 3.6; v += step) {
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(234,244,255,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + width - 20, ty);
    ctx.lineTo(x + width - 6, ty);
    ctx.stroke();
    ctx.fillStyle = 'rgba(234,244,255,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(v)), x + width - 26, ty + 5);
  }
  ctx.restore();
  // Centre readout box.
  ctx.fillStyle = colour;
  roundRect(ctx, x + 6, midY - 21, width - 12, 42, 9);
  ctx.fill();
  ctx.fillStyle = '#14202f';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + width / 2, midY + 8);
  ctx.fillStyle = INK;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(label + ' ' + unit, x + width / 2, y - 10);
}

function drawAltitudeTape(ctx, w, h, state) {
  tape(ctx, 22, h * 0.24, 104, h * 0.46, state.y, 50, 'ALT', 'm', '#8fd8ff');
  // Vertical speed arrow beside the tape.
  const vs = state.verticalSpeed;
  ctx.fillStyle = vs >= 0 ? '#57e389' : '#ff9d5c';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const arrow = vs > 1 ? '▲' : vs < -1 ? '▼' : '●';
  ctx.fillText(`${arrow} ${Math.abs(vs).toFixed(0)} m/s`, 74, h * 0.24 + h * 0.46 + 30);
}

function drawSpeedTape(ctx, w, h, state) {
  const knots = state.speed * 1.944;
  tape(ctx, w - 126, h * 0.24, 104, h * 0.46, knots, 20, 'SPEED', 'kt',
    knots < 74 ? '#ff8a7a' : '#ffd678');
  ctx.fillStyle = 'rgba(234,244,255,0.85)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(state.speed * 3.6)} km/h`, w - 74, h * 0.24 + h * 0.46 + 30);
}

function drawCompass(ctx, w, h, state) {
  const width = Math.min(560, w * 0.44);
  const x = w / 2 - width / 2;
  const y = h - 64;
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, width, 46, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.35)';
  ctx.stroke();
  const heading = headingDegrees(state);
  const pxPerDeg = width / 90;
  ctx.save();
  roundRect(ctx, x, y, width, 46, 12);
  ctx.clip();
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let deg = Math.floor((heading - 50) / 10) * 10; deg < heading + 55; deg += 10) {
    const shown = ((deg % 360) + 360) % 360;
    const tx = w / 2 + (deg - heading) * pxPerDeg;
    const cardinal = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[shown];
    ctx.strokeStyle = 'rgba(234,244,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(tx, y + 30);
    ctx.lineTo(tx, y + 40);
    ctx.stroke();
    ctx.fillStyle = cardinal ? ACCENT : 'rgba(234,244,255,0.8)';
    ctx.fillText(cardinal ?? String(shown / 10).padStart(2, '0'), tx, y + 24);
  }
  ctx.restore();
  // Fixed lubber line and numeric heading.
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y - 2);
  ctx.lineTo(w / 2 + 8, y - 2);
  ctx.lineTo(w / 2, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(Math.round(heading)).padStart(3, '0')}°`, w / 2, y - 12);
}

function gauge(ctx, cx, cy, r, fraction, label, valueText, colour) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, start, start + sweep);
  ctx.strokeStyle = 'rgba(234,244,255,0.25)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, start, start + sweep * Math.max(0, Math.min(1, fraction)));
  ctx.strokeStyle = colour;
  ctx.stroke();
  const needle = start + sweep * Math.max(0, Math.min(1, fraction));
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * (r - 18), cy + Math.sin(needle) * (r - 18));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = ACCENT;
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.62);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(valueText, cx, cy + r * 0.62 + 20);
}

function drawGauges(ctx, w, h, state) {
  const y = h - 108;
  gauge(ctx, 86, y, 56, state.throttle, 'THROTTLE',
    Math.round(state.throttle * 100) + '%', '#57e389');
  gauge(ctx, 212, y, 56, state.hull / 100, 'HULL',
    Math.round(state.hull) + '%', state.hull > 45 ? '#8fd8ff' : '#ff8a7a');
  // Artificial horizon.
  const cx = w - 86, cy = y, r = 56;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank);
  const pitchPx = state.pitch * 90;
  ctx.fillStyle = '#3d7dc4';
  ctx.fillRect(-r - 10, -r - 10 + pitchPx, (r + 10) * 2, r + 10);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r - 10, pitchPx, (r + 10) * 2, r + 10);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-r, pitchPx);
  ctx.lineTo(r, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(140,200,255,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 30, cy);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', cx, cy + r + 20);
}

function drawRouteProgress(ctx, w, h, state) {
  const x = w - 252, y = h - 176, width = 196;
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, width, 40, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(234,244,255,0.8)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ROUTE', x + 12, y + 17);
  const frac = Math.max(0, Math.min(1, state.z / WORLD.runwayEnd));
  ctx.fillStyle = 'rgba(234,244,255,0.22)';
  roundRect(ctx, x + 12, y + 24, width - 24, 7, 4);
  ctx.fill();
  ctx.fillStyle = ACCENT;
  roundRect(ctx, x + 12, y + 24, (width - 24) * frac, 7, 4);
  ctx.fill();
  // Ring ticks along the route bar.
  for (const ring of state.rings) {
    const tx = x + 12 + (width - 24) * (ring.z / WORLD.runwayEnd);
    ctx.fillStyle = ring.state === 'cleared' ? '#57e389'
      : ring.state === 'missed' ? '#ff8a7a' : 'rgba(234,244,255,0.75)';
    ctx.beginPath();
    ctx.arc(tx, y + 27.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMessage(ctx, w, h, state) {
  if (!state.message || state.elapsed > state.messageUntil) return;
  ctx.font = '800 30px system-ui, sans-serif';
  const tw = ctx.measureText(state.message).width;
  ctx.fillStyle = 'rgba(13,24,38,0.78)';
  roundRect(ctx, w / 2 - tw / 2 - 24, h * 0.16, tw + 48, 52, 14);
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.fillText(state.message, w / 2, h * 0.16 + 37);
}

function drawStallWarning(ctx, w, h, state, time) {
  if (state.speed >= 38 || state.finished) return;
  if (Math.floor(time * 3) % 2 === 0) return;
  ctx.fillStyle = 'rgba(190,40,30,0.88)';
  roundRect(ctx, w / 2 - 130, h * 0.3, 260, 46, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚠ STALL — nose down', w / 2, h * 0.3 + 33);
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Cockpit view: a lit instrument panel across the bottom of the screen,
// with the same gauges a pilot would glance at on final approach.
export function drawCockpit(ctx, w, h, state, time) {
  const panelY = h * 0.72;
  const grad = ctx.createLinearGradient(0, panelY, 0, h);
  grad.addColorStop(0, '#2c3442');
  grad.addColorStop(0.12, '#1b222e');
  grad.addColorStop(1, '#11161f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, panelY + 46);
  ctx.quadraticCurveTo(w / 2, panelY - 58, w, panelY + 46);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,181,46,0.5)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Windscreen pillars.
  ctx.fillStyle = '#161c26';
  for (const side of [0, 1]) {
    ctx.beginPath();
    const x0 = side ? w : 0;
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + (side ? -34 : 34), 0);
    ctx.lineTo(x0 + (side ? -92 : 92), panelY + 30);
    ctx.lineTo(x0, panelY + 60);
    ctx.closePath();
    ctx.fill();
  }

  const cy = panelY + (h - panelY) * 0.52;
  const knots = Math.round(state.speed * 1.944);
  gauge(ctx, w * 0.3, cy, 62, knots / 230, 'AIRSPEED', knots + ' kt', '#ffd678');
  gauge(ctx, w * 0.42, cy, 62, state.y / 620, 'ALTIMETER', Math.round(state.y) + ' m', '#8fd8ff');
  gauge(ctx, w * 0.58, cy, 62, state.throttle, 'THROTTLE',
    Math.round(state.throttle * 100) + '%', '#57e389');
  gauge(ctx, w * 0.7, cy, 62, state.hull / 100, 'HULL',
    Math.round(state.hull) + '%', '#8fd8ff');

  // Yoke that tilts with the bank.
  ctx.save();
  ctx.translate(w / 2, h - 34);
  ctx.rotate(-state.bank * 0.7);
  ctx.strokeStyle = '#0c0f14';
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.arc(0, 6, 74, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.strokeStyle = '#39424f';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(0, 6, 74, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.restore();

  // Warning lamps.
  const lamps = [
    ['STALL', state.speed < 38, '#ff5040'],
    ['PARCEL', state.parcel.aboard, '#ffb52e'],
    ['GEAR', state.y < 130, '#57e389'],
  ];
  lamps.forEach(([label, on, colour], i) => {
    const x = w * 0.5 + (i - 1) * 108;
    const y = panelY + 34;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = on ? colour : 'rgba(255,255,255,0.14)';
    ctx.fill();
    if (on) {
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fillStyle = colour + '33';
      ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 34);
  });
  void time;
}
