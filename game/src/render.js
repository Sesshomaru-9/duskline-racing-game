// All drawing: the dusk-lit circuit, the cars, skid marks, particles, HUD,
// minimap and menus. One canvas, no images — every pixel is drawn in code.

import { CENTRELINE, TRACK_LENGTH, TRACK_HALF_WIDTH, WORLD_WIDTH, WORLD_HEIGHT, headingAt, nearestSample } from './track.js';

// Deterministic scenery so the track looks the same every run.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261202);
export const TREES = [];
export const LIGHTS = [];
export const TYRES = [];
for (let i = 0; i < 130; i++) {
  const x = 60 + rand() * (WORLD_WIDTH - 120);
  const y = 60 + rand() * (WORLD_HEIGHT - 120);
  if (nearestSample(x, y).dist > TRACK_HALF_WIDTH + 95) {
    TREES.push({ x, y, r: 14 + rand() * 16, shade: rand() });
  }
}
for (let i = 0; i < 10; i++) {
  const idx = Math.floor((i / 10) * TRACK_LENGTH);
  const p = CENTRELINE[idx];
  const h = headingAt(idx);
  const side = i % 2 === 0 ? 1 : -1;
  const nx = -Math.sin(h) * side;
  const ny = Math.cos(h) * side;
  LIGHTS.push({ x: p[0] + nx * (TRACK_HALF_WIDTH + 42), y: p[1] + ny * (TRACK_HALF_WIDTH + 42) });
}
// Tyre stacks guard the outside of the hairpin (samples ~250-330).
for (let i = 0; i < 26; i++) {
  const idx = 245 + i * 3;
  const p = CENTRELINE[idx % TRACK_LENGTH];
  const h = headingAt(idx % TRACK_LENGTH);
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  TYRES.push({ x: p[0] + nx * (TRACK_HALF_WIDTH + 18), y: p[1] + ny * (TRACK_HALF_WIDTH + 18) });
}

function pathOf(ctx, pts, close = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawWorld(ctx, view, game) {
  const { camX, camY, scale, width, height } = view;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);

  // Grass: dusk meadow gradient, drawn as one big rect in world space.
  const g = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  g.addColorStop(0, '#2c2140');
  g.addColorStop(0.55, '#3a2b52');
  g.addColorStop(1, '#241a33');
  ctx.fillStyle = g;
  ctx.fillRect(camX - width, camY - height, width * 2, height * 2);

  // Faint mown stripes across the infield for a circuit feel.
  ctx.save();
  ctx.globalAlpha = 0.03;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < WORLD_HEIGHT / 160; i++) {
    ctx.fillRect(0, i * 160, WORLD_WIDTH, 80);
  }
  ctx.restore();

  // Kerbs: red/white dashed border under the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([30, 30]);
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 18;
  pathOf(ctx, CENTRELINE);
  ctx.strokeStyle = '#e5484d';
  ctx.stroke();
  ctx.lineDashOffset = 30;
  ctx.strokeStyle = '#f5f0e6';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;

  // Asphalt.
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  pathOf(ctx, CENTRELINE);
  ctx.strokeStyle = '#3d3a4d';
  ctx.stroke();
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 10;
  ctx.strokeStyle = '#45424f';
  ctx.stroke();

  // Centre dashed line.
  ctx.setLineDash([34, 30]);
  ctx.lineWidth = 4;
  pathOf(ctx, CENTRELINE);
  ctx.strokeStyle = 'rgba(245,240,230,0.5)';
  ctx.stroke();
  ctx.setLineDash([]);

  // Edge lines: thin pale strokes hugging the asphalt's rim.
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(245,240,230,0.7)';
  ctx.beginPath();
  for (let i = 0; i <= TRACK_LENGTH; i++) {
    const p = CENTRELINE[i % TRACK_LENGTH];
    const h = headingAt(i % TRACK_LENGTH);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const ex = p[0] + nx * (TRACK_HALF_WIDTH - 3);
    const ey = p[1] + ny * (TRACK_HALF_WIDTH - 3);
    if (i === 0) ctx.moveTo(ex, ey);
    else ctx.lineTo(ex, ey);
  }
  ctx.closePath();
  ctx.stroke();

  drawStartLine(ctx);
  drawTyres(ctx);
  drawTrees(ctx);
  drawLights(ctx, game.time);

  // Skid marks.
  ctx.lineCap = 'round';
  for (const s of game.skids) {
    ctx.strokeStyle = `rgba(12,10,18,${s.alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  // Smoke puffs.
  for (const p of game.smoke) {
    ctx.fillStyle = `rgba(220,215,230,${p.alpha * 0.35})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cars, backmarkers first so the player draws on top.
  const ordered = [...game.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of ordered) drawCar(ctx, car);

  ctx.restore();
}

function drawStartLine(ctx) {
  const p0 = CENTRELINE[0];
  const p1 = CENTRELINE[1];
  const h = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  const sq = 14;
  const rows = 2;
  const cols = Math.floor((TRACK_HALF_WIDTH * 2) / sq);
  ctx.save();
  ctx.translate(p0[0], p0[1]);
  ctx.rotate(h);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f0e6' : '#14101e';
      ctx.fillRect(-TRACK_HALF_WIDTH + c * sq, -7 + r * sq, sq, sq);
    }
  }
  ctx.restore();
}

function drawTyres(ctx) {
  for (const t of TYRES) {
    ctx.fillStyle = '#17141f';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c2836';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(ctx) {
  for (const t of TREES) {
    ctx.fillStyle = t.shade > 0.5 ? '#1d3a2a' : '#24402e';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,190,120,0.10)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLights(ctx, time) {
  for (const l of LIGHTS) {
    const glow = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 90);
    glow.addColorStop(0, 'rgba(255,214,140,0.30)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f0d18';
    ctx.fillRect(l.x - 3, l.y - 3, 6, 6);
    ctx.fillStyle = '#ffe6ad';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 26, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading + (car.slide * 0.0016));
  // Wheels.
  ctx.fillStyle = '#0d0b12';
  const wheelPos = [[-14, -13], [12, -13], [-14, 13], [12, 13]];
  for (const [wx, wy] of wheelPos) {
    roundRect(ctx, wx - 6, wy - 4, 12, 8, 2);
    ctx.fill();
  }
  // Body.
  const grad = ctx.createLinearGradient(-24, 0, 24, 0);
  grad.addColorStop(0, shade(car.color, -30));
  grad.addColorStop(0.5, car.color);
  grad.addColorStop(1, shade(car.color, 25));
  ctx.fillStyle = grad;
  roundRect(ctx, -24, -12, 48, 24, 8);
  ctx.fill();
  // Nose stripe (player gets a white centre stripe).
  if (car.isPlayer) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-24, -3, 48, 6);
  }
  // Cabin.
  ctx.fillStyle = '#14101e';
  roundRect(ctx, -6, -9, 16, 18, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,220,255,0.85)';
  roundRect(ctx, -3, -7, 10, 14, 4);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = shade(car.color, -45);
  roundRect(ctx, 20, -14, 5, 28, 2);
  ctx.fill();
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(-25, -10, 3, 4);
  ctx.fillRect(-25, 6, 3, 4);
  // Number on the roof.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.isPlayer ? '1' : car.number || '', 2, 0);
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

// ---- HUD ----

export function drawHUD(ctx, game, view) {
  const { width, height } = view;
  const player = game.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap, position, times.
  panel(ctx, 16, 14, 250, 132);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, game.totalLaps)}/${game.totalLaps}`, 30, 56);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`P${game.playerPosition}/4`, 30, 86);
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '18px sans-serif';
  ctx.fillText(`TIME ${formatTime(game.raceTime)}`, 30, 114);
  ctx.fillText(`BEST ${game.bestLap ? formatTime(game.bestLap) : '--:--.---'}`, 30, 138);

  // Top-right: speed.
  panel(ctx, width - 236, 14, 220, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(`${Math.round(player.kmh)}`, width - 44, 66);
  ctx.fillStyle = '#c9c2d8';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('km/h', width - 44, 90);
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, width - 220, 102, 188, 8, 4);
  ctx.fill();
  ctx.fillStyle = player.kmh > 200 ? '#e5484d' : '#ffb020';
  const w = Math.min(1, player.kmh / 260) * 188;
  if (w > 0) {
    roundRect(ctx, width - 220, 102, w, 8, 4);
    ctx.fill();
  }

  // Standings, right side under the speed.
  panel(ctx, width - 236, 134, 220, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c9c2d8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('STANDINGS', width - 222, 156);
  ctx.font = '16px sans-serif';
  game.standings.forEach((s, i) => {
    const y = 180 + i * 20;
    ctx.fillStyle = s.isPlayer ? '#ffe9a8' : '#f5f0e6';
    ctx.fillText(`${i + 1}. ${s.name}`, width - 222, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c9c2d8';
    ctx.fillText(s.gap, width - 30, y);
    ctx.textAlign = 'left';
  });

  // Centre messages.
  if (game.message) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const tw = ctx.measureText(game.message).width;
    roundRect(ctx, width / 2 - tw / 2 - 18, 158, tw + 36, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(game.message, width / 2, 195);
  }

  // Countdown lights.
  if (game.phase === 'countdown') {
    const cx = width / 2;
    const cy = 120;
    for (let i = 0; i < 3; i++) {
      const lit = game.countdownStep > i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(cx - 56 + i * 56, cy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#f5f0e6';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.countdownStep >= 3 ? 'GO!' : `${3 - game.countdownStep}`, cx, cy + 64);
  }

  // Speed streaks at the edges when flat out.
  if (player.kmh > 190 && game.phase === 'racing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const y = ((i * 173 + Math.floor(game.time * 900)) % height);
      const x = i % 2 === 0 ? 8 : width - 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 46);
      ctx.stroke();
    }
  }

  drawMinimap(ctx, game, width, height);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,10,22,0.62)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, game, width, height) {
  const mw = 190;
  const mh = 140;
  const x0 = width - mw - 16;
  const y0 = height - mh - 16;
  panel(ctx, x0 - 8, y0 - 8, mw + 16, mh + 16);
  const sx = mw / WORLD_WIDTH;
  const sy = mh / WORLD_HEIGHT;
  ctx.save();
  ctx.translate(x0, y0);
  ctx.strokeStyle = 'rgba(245,240,230,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(CENTRELINE[0][0] * sx, CENTRELINE[0][1] * sy);
  for (let i = 1; i < TRACK_LENGTH; i++) ctx.lineTo(CENTRELINE[i][0] * sx, CENTRELINE[i][1] * sy);
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const s = CENTRELINE[0];
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(s[0] * sx - 3, s[1] * sy - 3, 6, 6);
  for (const car of game.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(car.x * sx, car.y * sy, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SUNSET CIRCUIT', x0, y0 + mh + 24);
}

// ---- Menus ----

export function drawTitle(ctx, game, view, hover) {
  const { width, height } = view;
  ctx.save();
  // Dusk sky wash over the whole screen.
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#1b1430');
  g.addColorStop(0.6, '#3a2340');
  g.addColorStop(1, '#120d1d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  // Sun low on the horizon, off to the right so it never sits behind text.
  const sun = ctx.createRadialGradient(width * 0.8, height * 0.28, 10, width * 0.8, height * 0.28, 230);
  sun.addColorStop(0, 'rgba(255,176,80,0.9)');
  sun.addColorStop(0.35, 'rgba(255,120,90,0.45)');
  sun.addColorStop(1, 'rgba(255,120,90,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffb050';
  ctx.beginPath();
  ctx.arc(width * 0.8, height * 0.28, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('DUSKLINE RACING', width / 2, 150);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Sunset Circuit Grand Prix  •  3 laps  •  4 cars', width / 2, 196);
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '19px sans-serif';
  ctx.fillText('Out-brake the field into the hairpin. Mind the kerbs. Win at dusk.', width / 2, 232);

  // The field, as a starting-grid card.
  panel(ctx, width / 2 - 260, 270, 520, 168);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c9c2d8';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('THE FIELD', width / 2 - 238, 298);
  ctx.font = '19px sans-serif';
  const field = [
    ['P1', 'VEX', '#2dd4bf', 'The metronome — never misses an apex'],
    ['P2', 'MIRA', '#e879f9', 'Late braker, loves the S-curves'],
    ['P3', 'KODA', '#a3e635', 'Steady, quick out of slow corners'],
    ['P4', 'YOU', '#ffb020', 'Amber comet — last on the grid, first by sunset'],
  ];
  field.forEach((row, i) => {
    const y = 326 + i * 26;
    ctx.fillStyle = row[2];
    ctx.fillRect(width / 2 - 238, y - 13, 14, 14);
    ctx.fillStyle = '#f5f0e6';
    ctx.fillText(`${row[0]}  ${row[1]}`, width / 2 - 214, y);
    ctx.fillStyle = '#c9c2d8';
    ctx.fillText(row[3], width / 2 - 60, y);
  });

  // Controls.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '17px sans-serif';
  ctx.fillText('↑ / W accelerate    ↓ / S brake & reverse    ← → / A D steer    SPACE handbrake drift', width / 2, 478);
  ctx.fillText('P pause    M mute    R restart    Mouse: click the buttons', width / 2, 504);

  // Start button.
  const bx = width / 2 - 150;
  const by = 540;
  const bw = 300;
  const bh = 64;
  const isHover = hover && hover.x >= bx && hover.x <= bx + bw && hover.y >= by && hover.y <= by + bh;
  ctx.fillStyle = isHover ? '#ffcf5c' : '#ffb020';
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.fillStyle = '#171226';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('START RACE', width / 2, by + 41);
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '16px sans-serif';
  ctx.fillText('or press Enter', width / 2, by + 92);
  ctx.restore();
  return { x: bx, y: by, w: bw, h: bh };
}

export function drawResults(ctx, game, view, hover) {
  const { width, height } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,18,0.72)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 300, 120, 600, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(game.playerPosition === 1 ? 'YOU WIN!' : `P${game.playerPosition} — RACE OVER`, width / 2, 180);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '20px sans-serif';
  ctx.fillText(`Sunset Circuit  •  ${game.totalLaps} laps`, width / 2, 214);
  ctx.textAlign = 'left';
  ctx.font = '19px sans-serif';
  game.standings.forEach((s, i) => {
    const y = 258 + i * 34;
    ctx.fillStyle = s.isPlayer ? '#ffe9a8' : '#f5f0e6';
    ctx.fillText(`${i + 1}.  ${s.name}`, width / 2 - 260, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c9c2d8';
    ctx.fillText(s.gap, width / 2 + 260, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '18px sans-serif';
  ctx.fillText(`Total time  ${formatTime(game.player.finishTime)}      Best lap  ${formatTime(game.bestLap)}`, width / 2, 420);
  const bx = width / 2 - 150;
  const by = 460;
  const isHover = hover && hover.x >= bx && hover.x <= bx + 300 && hover.y >= by && hover.y <= by + 64;
  ctx.fillStyle = isHover ? '#ffcf5c' : '#ffb020';
  roundRect(ctx, bx, by, 300, 64, 14);
  ctx.fill();
  ctx.fillStyle = '#171226';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('RACE AGAIN', width / 2, by + 40);
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '16px sans-serif';
  ctx.fillText('or press R', width / 2, by + 90);
  ctx.restore();
  return { x: bx, y: by, w: 300, h: 64 };
}

export function drawPaused(ctx, view) {
  const { width, height } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,18,0.6)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('PAUSED', width / 2, height / 2 - 10);
  ctx.fillStyle = '#c9c2d8';
  ctx.font = '20px sans-serif';
  ctx.fillText('Press P to resume  •  R to restart', width / 2, height / 2 + 30);
  ctx.restore();
}

export function formatTime(t) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
