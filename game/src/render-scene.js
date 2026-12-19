// Chase-camera rendering of the canyon: sky, terraced terrain, the river,
// rings, village, strip and the courier plane itself. Plain Canvas 2D with
// a hand-rolled perspective projection — no engine, no assets.

import { WORLD, SKIES } from './config.js';
import { terrainHeight, riverCentreX, hash2, treesInCell, PARCEL_PAD } from './world.js';

export function makeCamera(state, mode) {
  const back = mode === 'cockpit' ? 0 : 36;
  return {
    x: state.x - Math.sin(state.heading) * back,
    y: state.y + (mode === 'cockpit' ? 2.5 : 13),
    z: state.z - Math.cos(state.heading) * back,
    heading: state.heading,
    pitch: state.pitch * 0.55,
  };
}

export function projector(cam, w, h) {
  const focal = h * 0.98;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const tanP = Math.tan(cam.pitch);
  return function project(x, y, z) {
    const dx = x - cam.x, dz = z - cam.z;
    const fwd = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    if (fwd < 4) return null;
    const up = (y - cam.y) - fwd * tanP;
    return {
      x: w / 2 + (right / fwd) * focal,
      y: h * 0.52 - (up / fwd) * focal,
      fwd,
      scale: focal / fwd,
    };
  };
}

export function drawScene(ctx, w, h, state, world, time, skyName, cameraMode) {
  const sky = SKIES[skyName];
  const cam = makeCamera(state, cameraMode);
  const project = projector(cam, w, h);
  drawSky(ctx, w, h, sky, skyName, state, time);
  drawTerrain(ctx, w, h, state, project, skyName);
  drawRunway(ctx, state, project, skyName, time);
  drawParcelPad(ctx, project, skyName, time);
  drawHouses(ctx, world.houses, project, skyName);
  drawTrees(ctx, state, project, skyName);
  drawBalloons(ctx, world.balloons, project, time, skyName);
  drawRings(ctx, state, project, time, skyName);
  drawFallingParcel(ctx, state, project);
  drawClouds(ctx, world.clouds, project, sky, time);
  if (cameraMode === 'chase') drawCourierPlane(ctx, w, h, state, time, skyName);
  drawSpeedStreaks(ctx, w, h, state, time);
}

function drawSky(ctx, w, h, sky, skyName, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (skyName === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 150; i++) {
      const sx = hash2(i, 101) * w;
      const sy = hash2(i, 103) * h * 0.5;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = 0.35 + tw * 0.6;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Sun (or moon) sliding with heading so turns feel real.
  const sunX = w * 0.78 - state.heading * w * 0.55;
  const sunY = skyName === 'day' ? h * 0.16 : skyName === 'dusk' ? h * 0.42 : h * 0.14;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, sky.sun);
  glow.addColorStop(0.25, sky.sun + '88');
  glow.addColorStop(1, sky.sun + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.beginPath();
  ctx.arc(sunX, sunY, skyName === 'night' ? 24 : 34, 0, Math.PI * 2);
  ctx.fillStyle = sky.sun;
  ctx.fill();
  if (skyName === 'night') {
    ctx.beginPath();
    ctx.arc(sunX + 13, sunY - 7, 20, 0, Math.PI * 2);
    ctx.fillStyle = sky.top;
    ctx.fill();
  }

  // Two silhouette ridge lines on the horizon.
  for (const [base, amp, colour] of [[0.52, 46, sky.hillFar], [0.56, 30, sky.hillNear]]) {
    ctx.beginPath();
    ctx.moveTo(0, h * base + amp);
    for (let x = 0; x <= w; x += 32) {
      const n = Math.sin((x + state.heading * 900) * 0.004 + base * 40)
        + Math.sin((x + state.heading * 900) * 0.011) * 0.5;
      ctx.lineTo(x, h * base - Math.abs(n) * amp);
    }
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(0, h * 0.72);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function terrainColour(x, z, height, skyName) {
  // The home strip sits on a grass bench: no river through the runway.
  const nearStrip = z > WORLD.runwayStart - 450
    && Math.abs(x - riverCentreX(WORLD.runwayStart)) < 210;
  const riverDist = nearStrip ? 9999 : Math.abs(x - riverCentreX(z));
  const checker = (Math.floor(x / 170) + Math.floor(z / 170)) % 2 === 0;
  if (skyName === 'night') {
    if (riverDist < 105) return checker ? '#1d4e6e' : '#235a7d';
    if (height > 360) return '#3d4a63';
    if (height > 170) return checker ? '#24402e' : '#2a4a35';
    return checker ? '#1e3d29' : '#265033';
  }
  if (riverDist < 105) return checker ? '#2f8fc4' : '#3aa3d6';
  if (riverDist < 140) return '#d9c58f';                      // sandy bank
  if (height > 400) return checker ? '#e8eef2' : '#d5dee6';   // snowy tops
  if (height > 250) return checker ? '#8a7a63' : '#7c6c56';   // rock
  if (height > 120) return checker ? '#4e7d46' : '#578a4c';   // pine slopes
  if (height > 42) return checker ? '#69a854' : '#74b45c';    // terraces
  return checker ? '#8fca6a' : '#9bd877';                     // meadow
}

function drawTerrain(ctx, w, h, state, project, skyName) {
  const rows = [];
  let z = Math.floor((state.z - 120) / 120) * 120;
  for (let i = 0; i < 30; i++) {
    rows.push(z);
    z += 120 + i * 14;                    // rows stretch with distance
  }
  const offsets = [];
  for (let o = -1960; o <= 1960; o += 140) offsets.push(o);

  // Far to near so nearer ground paints over the horizon haze.
  for (let r = rows.length - 2; r >= 0; r--) {
    const z0 = rows[r], z1 = rows[r + 1];
    for (let c = 0; c < offsets.length - 1; c++) {
      const cx0 = riverCentreX(z0) + offsets[c];
      const cx1 = riverCentreX(z0) + offsets[c + 1];
      const nx0 = riverCentreX(z1) + offsets[c];
      const nx1 = riverCentreX(z1) + offsets[c + 1];
      const p1 = project(cx0, terrainHeight(cx0, z0), z0);
      const p2 = project(cx1, terrainHeight(cx1, z0), z0);
      const p3 = project(nx1, terrainHeight(nx1, z1), z1);
      const p4 = project(nx0, terrainHeight(nx0, z1), z1);
      if (!p1 || !p2 || !p3 || !p4) continue;
      const midX = (cx0 + cx1) / 2, midZ = (z0 + z1) / 2;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.fillStyle = terrainColour(midX, midZ, terrainHeight(midX, midZ), skyName);
      ctx.fill();
    }
  }
  // Distance haze band where terrain meets sky.
  const haze = ctx.createLinearGradient(0, h * 0.4, 0, h * 0.62);
  haze.addColorStop(0, SKIES[skyName].fog + '0)');
  haze.addColorStop(1, SKIES[skyName].fog + '0.35)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.4, w, h * 0.22);
}

function quad(ctx, pts, fill) {
  if (pts.some(p => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawRunway(ctx, state, project, skyName, time) {
  const cx = riverCentreX(WORLD.runwayStart);
  const hw = WORLD.runwayHalfWidth;
  const y = 9;
  quad(ctx, [
    project(cx - hw, y, WORLD.runwayStart), project(cx + hw, y, WORLD.runwayStart),
    project(cx + hw, y, WORLD.runwayEnd), project(cx - hw, y, WORLD.runwayEnd),
  ], skyName === 'night' ? '#2b3242' : '#4a4f57');
  // Centreline dashes and threshold bars.
  for (let z = WORLD.runwayStart + 60; z < WORLD.runwayEnd - 40; z += 110) {
    quad(ctx, [
      project(cx - 2.2, y + 0.4, z), project(cx + 2.2, y + 0.4, z),
      project(cx + 2.2, y + 0.4, z + 52), project(cx - 2.2, y + 0.4, z + 52),
    ], '#f5f2e4');
  }
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    quad(ctx, [
      project(cx + i * 7 - 2, y + 0.4, WORLD.runwayStart + 18),
      project(cx + i * 7 + 2, y + 0.4, WORLD.runwayStart + 18),
      project(cx + i * 7 + 2, y + 0.4, WORLD.runwayStart + 78),
      project(cx + i * 7 - 2, y + 0.4, WORLD.runwayStart + 78),
    ], '#f5f2e4');
  }
  // Edge lights, pulsing gently; approach strobes walk toward the threshold.
  for (let z = WORLD.runwayStart; z <= WORLD.runwayEnd; z += 95) {
    for (const side of [-1, 1]) {
      const p = project(cx + side * (hw + 5), y + 2, z);
      if (!p) continue;
      const r = Math.max(1.6, p.scale * 1.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * (skyName === 'night' ? 2.2 : 1.2), 0, Math.PI * 2);
      ctx.fillStyle = skyName === 'night' ? 'rgba(255,214,120,0.35)' : 'rgba(255,214,120,0.5)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd678';
      ctx.fill();
    }
  }
  const strobe = Math.floor(time * 2.2) % 6;
  for (let i = 0; i < 6; i++) {
    const p = project(cx, y + 2, WORLD.runwayStart - 60 - i * 70);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, p.scale * 2), 0, Math.PI * 2);
    ctx.fillStyle = i === strobe ? '#ffffff' : 'rgba(160,220,255,0.8)';
    ctx.fill();
  }
  // Little windsock by the threshold.
  const sockBase = project(cx + hw + 42, y, WORLD.runwayStart + 40);
  const sockTop = project(cx + hw + 42, y + 26, WORLD.runwayStart + 40);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = Math.max(1.5, sockBase.scale * 0.8);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flutter = Math.sin(time * 6) * 4 * sockTop.scale;
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 30 * sockTop.scale, sockTop.y + 5 * sockTop.scale + flutter);
    ctx.lineTo(sockTop.x, sockTop.y + 10 * sockTop.scale);
    ctx.closePath();
    ctx.fillStyle = '#ff7a3c';
    ctx.fill();
  }
}

function drawParcelPad(ctx, project, skyName, time) {
  const pulse = 0.75 + Math.sin(time * 3) * 0.25;
  for (const [radius, colour] of [[PARCEL_PAD.radius, 'rgba(255,170,60,0.30)'],
    [PARCEL_PAD.radius * 0.55, 'rgba(255,120,50,0.45)']]) {
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = i / 28 * Math.PI * 2;
      const x = PARCEL_PAD.x + Math.cos(a) * radius;
      const z = PARCEL_PAD.z + Math.sin(a) * radius;
      const p = project(x, terrainHeight(x, z) + 1.5, z);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  // A light pillar so the pad reads from far away.
  const base = project(PARCEL_PAD.x, terrainHeight(PARCEL_PAD.x, PARCEL_PAD.z), PARCEL_PAD.z);
  const top = project(PARCEL_PAD.x, terrainHeight(PARCEL_PAD.x, PARCEL_PAD.z) + 190, PARCEL_PAD.z);
  if (base && top) {
    const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
    grad.addColorStop(0, 'rgba(255,190,80,0)');
    grad.addColorStop(1, `rgba(255,190,80,${0.55 * pulse})`);
    ctx.fillStyle = grad;
    const halfW = Math.max(4, base.scale * 34);
    ctx.fillRect(base.x - halfW, top.y, halfW * 2, base.y - top.y);
  }
}

function drawHouses(ctx, houses, project, skyName) {
  const sorted = [...houses].sort((a, b) => b.z - a.z);
  for (const house of sorted) {
    const p = project(house.x, house.y, house.z);
    if (!p || p.fwd > 2400) continue;
    const wpx = house.w * p.scale;
    const hpx = house.w * 0.62 * p.scale;
    if (wpx < 2) continue;
    const walls = ['#f2e3c6', '#e8cfae', '#dfe8ee', '#f0d5c0'][Math.floor(house.hue * 4)];
    ctx.fillStyle = skyName === 'night' ? '#4a4238' : walls;
    ctx.fillRect(p.x - wpx / 2, p.y - hpx, wpx, hpx);
    ctx.beginPath();
    ctx.moveTo(p.x - wpx * 0.62, p.y - hpx);
    ctx.lineTo(p.x, p.y - hpx * 1.55);
    ctx.lineTo(p.x + wpx * 0.62, p.y - hpx);
    ctx.closePath();
    ctx.fillStyle = ['#b5502f', '#8f4a34', '#6e7f8a'][Math.floor(house.hue * 3)];
    ctx.fill();
    if (skyName !== 'day' && wpx > 9) {
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(p.x - wpx * 0.28, p.y - hpx * 0.72, wpx * 0.18, hpx * 0.3);
      ctx.fillRect(p.x + wpx * 0.12, p.y - hpx * 0.72, wpx * 0.18, hpx * 0.3);
    }
  }
}

function drawTrees(ctx, state, project, skyName) {
  const cell = 160;
  const cz0 = Math.floor((state.z - 80) / cell);
  const trees = [];
  for (let cz = cz0 + 14; cz >= cz0; cz--) {
    const centreCell = Math.floor(riverCentreX(cz * cell) / cell);
    for (let cx = centreCell - 7; cx <= centreCell + 7; cx++) {
      for (const tree of treesInCell(cx, cz)) trees.push(tree);
    }
  }
  trees.sort((a, b) => b.z - a.z);
  for (const tree of trees) {
    const p = project(tree.x, tree.y, tree.z);
    if (!p || p.fwd > 2300) continue;
    const size = 26 * tree.s * p.scale;
    if (size < 2.5) continue;
    ctx.fillStyle = skyName === 'night' ? '#17301f' : '#2c5a34';
    for (let tier = 0; tier < 3; tier++) {
      const tw = size * (0.62 - tier * 0.16);
      const ty = p.y - size * (0.35 + tier * 0.34);
      ctx.beginPath();
      ctx.moveTo(p.x - tw / 2, ty);
      ctx.lineTo(p.x, ty - size * 0.55);
      ctx.lineTo(p.x + tw / 2, ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5a4230';
    ctx.fillRect(p.x - size * 0.04, p.y - size * 0.36, size * 0.08, size * 0.36);
  }
}

function drawBalloons(ctx, balloons, project, time, skyName) {
  for (const balloon of balloons) {
    const bob = Math.sin(time * 0.5 + balloon.phase) * 9;
    const p = project(balloon.x, balloon.y + bob, balloon.z);
    if (!p || p.fwd > 3200) continue;
    const r = 34 * p.scale;
    if (r < 3) continue;
    const stripes = ['#e8546d', '#f2a03d', '#3d9db5', '#7d5ba6'];
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * (1 - i * 0.24), r * 1.18, 0, 0, Math.PI * 2);
      ctx.fillStyle = stripes[(i + Math.floor(balloon.hue * 4)) % 4];
      ctx.globalAlpha = skyName === 'night' ? 0.75 : 1;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(60,40,20,0.8)';
    ctx.lineWidth = Math.max(1, p.scale);
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.4, p.y + r * 0.95);
    ctx.lineTo(p.x - r * 0.22, p.y + r * 1.5);
    ctx.moveTo(p.x + r * 0.4, p.y + r * 0.95);
    ctx.lineTo(p.x + r * 0.22, p.y + r * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(p.x - r * 0.26, p.y + r * 1.5, r * 0.52, r * 0.36);
  }
}

function drawRings(ctx, state, project, time, skyName) {
  const sorted = [...state.rings].sort((a, b) => b.z - a.z);
  for (const ring of sorted) {
    if (ring.z < state.z - 80) continue;
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    const isNext = ring.state === 'next';
    const colour = ring.state === 'cleared' ? '#57e389'
      : ring.state === 'missed' ? 'rgba(200,90,80,0.55)'
      : isNext ? '#ffb52e' : 'rgba(140,220,255,0.75)';
    // Ring as a projected circle, so it foreshortens honestly.
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const p = project(ring.x + Math.cos(a) * ring.radius,
        ring.y + Math.sin(a) * ring.radius, ring.z);
      if (p) points.push(p);
    }
    if (points.length < 8) continue;
    const width = Math.max(2, centre.scale * (isNext ? 5.2 : 3.4));
    ctx.beginPath();
    points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.strokeStyle = colour;
    ctx.lineWidth = width * (isNext ? 2.6 + Math.sin(time * 4) * 0.5 : 2);
    ctx.globalAlpha = 0.28;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = width;
    ctx.stroke();
    // Rotating marker beads on the next ring.
    if (isNext) {
      for (let i = 0; i < 4; i++) {
        const a = time * 1.6 + i * Math.PI / 2;
        const p = project(ring.x + Math.cos(a) * ring.radius,
          ring.y + Math.sin(a) * ring.radius, ring.z);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2.5, centre.scale * 3.4), 0, Math.PI * 2);
        ctx.fillStyle = '#fff2cf';
        ctx.fill();
      }
      // Distance tag under the ring.
      const dist = Math.max(0, Math.round(ring.z - state.z));
      ctx.font = `700 ${Math.max(13, Math.min(24, centre.scale * 15))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,30,45,0.65)';
      const label = `RING ${ring.index + 1} · ${dist} m`;
      const tw = ctx.measureText(label).width;
      const ly = centre.y + ring.radius * centre.scale + 30;
      roundRect(ctx, centre.x - tw / 2 - 10, ly - 20, tw + 20, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(label, centre.x, ly);
    }
  }
}

function drawFallingParcel(ctx, state, project) {
  const parcel = state.parcel.falling;
  if (!parcel) return;
  const p = project(parcel.x, parcel.y, parcel.z);
  if (!p) return;
  const s = Math.max(4, p.scale * 7);
  // Parachute canopy, lines and the crate.
  ctx.beginPath();
  ctx.arc(p.x, p.y - s * 1.7, s * 1.5, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#ff8c42';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,20,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(p.x - s * 1.5, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
  ctx.moveTo(p.x + s * 1.5, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.fillStyle = '#a9743f';
  ctx.fillRect(p.x - s * 0.55, p.y, s * 1.1, s * 0.9);
  ctx.strokeStyle = '#6e4a26';
  ctx.strokeRect(p.x - s * 0.55, p.y, s * 1.1, s * 0.9);
}

function drawClouds(ctx, clouds, project, sky, time) {
  const sorted = [...clouds].sort((a, b) => b.z - a.z);
  for (const cloud of sorted) {
    const driftX = cloud.x + ((time * cloud.drift) % 300);
    const p = project(driftX, cloud.y, cloud.z);
    if (!p || p.fwd > 4200) continue;
    const r = cloud.s * p.scale;
    if (r < 6) continue;
    ctx.fillStyle = sky.cloud;
    for (const [ox, oy, orr] of [[0, 0, 1], [-0.75, 0.14, 0.68], [0.78, 0.12, 0.72], [0.25, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, r * orr, r * orr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The courier plane seen from behind-above: high wing, striped fuselage,
// spinning prop blur, nav lights and the parcel slung underneath.
export function drawCourierPlane(ctx, w, h, state, time, skyName) {
  const cx = w / 2 + Math.sin(time * 1.7) * 3;
  const cy = h * 0.66 - state.pitch * h * 0.1 + Math.sin(time * 2.3) * 2.5;
  const s = h / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank * 0.82);
  ctx.scale(s, s);

  // Soft shadow blob is skipped; instead a faint slipstream.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 168, 26);
    ctx.quadraticCurveTo(side * 196, 66, side * 188, 128);
    ctx.stroke();
  }

  // Tailplane and fin.
  ctx.fillStyle = '#c93b3b';
  ctx.beginPath();
  ctx.moveTo(-64, 74); ctx.lineTo(64, 74); ctx.lineTo(46, 96); ctx.lineTo(-46, 96);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 44); ctx.lineTo(10, 92); ctx.lineTo(-10, 92);
  ctx.closePath();
  ctx.fillStyle = '#e85454';
  ctx.fill();
  ctx.fillStyle = '#fff4e0';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EC', 0, 86);

  // Main wing with rounded tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-190, 0, 190, 0);
  wingGrad.addColorStop(0, '#d94f4f');
  wingGrad.addColorStop(0.5, '#f27059');
  wingGrad.addColorStop(1, '#d94f4f');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-196, 6);
  ctx.quadraticCurveTo(-200, -16, -168, -18);
  ctx.lineTo(168, -18);
  ctx.quadraticCurveTo(200, -16, 196, 6);
  ctx.quadraticCurveTo(120, 20, 0, 18);
  ctx.quadraticCurveTo(-120, 20, -196, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,30,30,0.55)';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 92, -16); ctx.lineTo(side * 92, 14);
    ctx.moveTo(side * 150, -15); ctx.lineTo(side * 150, 10);
    ctx.stroke();
  }
  // Wing struts down to the fuselage.
  ctx.strokeStyle = '#8a3a3a';
  ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 96, 10); ctx.lineTo(side * 26, 58);
    ctx.stroke();
  }

  // Fuselage: cream body, red cheatline, tapered tail.
  const bodyGrad = ctx.createLinearGradient(0, -34, 0, 96);
  bodyGrad.addColorStop(0, '#fff6e3');
  bodyGrad.addColorStop(1, '#ecd9b8');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.quadraticCurveTo(34, -52, 36, -8);
  ctx.quadraticCurveTo(34, 44, 16, 92);
  ctx.lineTo(-16, 92);
  ctx.quadraticCurveTo(-34, 44, -36, -8);
  ctx.quadraticCurveTo(-34, -52, 0, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d94f4f';
  ctx.beginPath();
  ctx.moveTo(-35, 22);
  ctx.quadraticCurveTo(0, 32, 35, 22);
  ctx.lineTo(31, 40);
  ctx.quadraticCurveTo(0, 50, -31, 40);
  ctx.closePath();
  ctx.fill();

  // Canopy with a pilot silhouette and a glint.
  const canopyGrad = ctx.createLinearGradient(-24, -44, 24, 8);
  canopyGrad.addColorStop(0, '#bfe6f7');
  canopyGrad.addColorStop(0.55, '#5d93b8');
  canopyGrad.addColorStop(1, '#33566e');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -18, 25, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(30,40,55,0.85)';
  ctx.beginPath();
  ctx.arc(0, -16, 10.5, 0, Math.PI * 2);       // helmet
  ctx.fill();
  ctx.fillRect(-11, -8, 22, 16);                // shoulders
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(0, -20, 10.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();                                    // helmet stripe
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-11, -34, 6, 13, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Propeller blur disc and spinner at the nose.
  ctx.beginPath();
  ctx.ellipse(0, -62, 58, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,42,52,0.30)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,42,52,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -62, 58, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  const bladeAngle = time * 55;
  ctx.strokeStyle = 'rgba(30,30,40,0.75)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeAngle) * -54, -62 + Math.sin(bladeAngle) * 11);
  ctx.lineTo(Math.cos(bladeAngle) * 54, -62 - Math.sin(bladeAngle) * 11);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -60, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#c93b3b';
  ctx.fill();

  // Landing gear legs and spats.
  ctx.strokeStyle = '#5a4a3a';
  ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 24, 52); ctx.lineTo(side * 46, 92);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 48, 98, 13, 19, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a3f47';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 48, 98, 6, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c8ccd2';
    ctx.fill();
  }

  // The parcel, slung under the belly until dropped.
  if (state.parcel.aboard) {
    ctx.fillStyle = '#a9743f';
    ctx.fillRect(-19, 56, 38, 28);
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-19, 56, 38, 28);
    ctx.beginPath();
    ctx.moveTo(-19, 70); ctx.lineTo(19, 70);
    ctx.moveTo(0, 56); ctx.lineTo(0, 84);
    ctx.stroke();
    ctx.fillStyle = '#fff4e0';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('MAIL', 0, 74);
  }

  // Navigation lights: red left, green right, white tail strobe.
  const strobeOn = (time % 1.1) < 0.09;
  for (const [x, y, colour] of [[-196, 2, '#ff4040'], [196, 2, '#37e08b']]) {
    ctx.beginPath();
    ctx.arc(x, y, skyName === 'night' ? 11 : 7, 0, Math.PI * 2);
    ctx.fillStyle = colour + '55';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  if (strobeOn) {
    ctx.beginPath();
    ctx.arc(0, 96, 13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  }
  ctx.restore();
}

function drawSpeedStreaks(ctx, w, h, state, time) {
  if (state.speed < 84) return;
  const strength = Math.min(1, (state.speed - 84) / 34);
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * strength})`;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 14; i++) {
    const seed = hash2(i, Math.floor(time * 7));
    const angle = seed * Math.PI * 2;
    const r0 = Math.min(w, h) * (0.34 + seed * 0.2);
    const x = w / 2 + Math.cos(angle) * r0;
    const y = h / 2 + Math.sin(angle) * r0 * 0.72;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * 46 * strength, y + Math.sin(angle) * 30 * strength);
    ctx.stroke();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
