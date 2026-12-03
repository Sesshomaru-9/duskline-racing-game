// Duskline Racing — bootstrap: canvas sizing, the frame loop, camera, menus
// and the staging hook the screenshot run uses to pose the game.

import { Game } from './game.js';
import { Input } from './input.js';
import { drawWorld, drawHUD, drawTitle, drawResults, drawPaused } from './render.js';
import { CENTRELINE, TRACK_LENGTH, headingAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = new Game();
const input = new Input(canvas);

let titleButton = null;
let resultsButton = null;

function resize() {
  const w = Math.min(1600, Math.floor(window.innerWidth));
  const h = Math.min(1000, Math.floor(window.innerHeight));
  canvas.width = w;
  canvas.height = h;
}
window.addEventListener('resize', resize);
resize();

// Camera follows the player with a soft lag, so speed reads in the frame.
const camera = { x: game.player.x, y: game.player.y };
function updateCamera(dt) {
  const p = game.player;
  const ahead = 90;
  const tx = p.x + Math.cos(p.heading) * ahead;
  const ty = p.y + Math.sin(p.heading) * ahead;
  const k = 1 - Math.pow(0.0015, dt);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
}

let last = performance.now();
let fpsDebt = 0;

function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsDebt += dt;

  // Fixed-step updates so the race behaves the same on any display.
  while (fpsDebt >= 1 / 60) {
    tick(1 / 60);
    fpsDebt -= 1 / 60;
  }
  render();
  requestAnimationFrame(frame);
}

function tick(dt) {
  const click = input.consumeClick();

  if (game.phase === 'title') {
    if (click && titleButton && inside(click, titleButton)) game.startRace();
    else if (input.pressed('Enter')) game.startRace();
    updateCamera(dt);
    return;
  }
  if (game.phase === 'finished') {
    if (click && resultsButton && inside(click, resultsButton)) game.startRace();
    else if (input.pressed('r') || input.pressed('R')) game.startRace();
    updateCamera(dt);
    return;
  }
  if (input.pressed('p') || input.pressed('P')) {
    if (!tick._pHeld) {
      game.togglePause();
      tick._pHeld = true;
    }
  } else {
    tick._pHeld = false;
  }
  if (input.pressed('m') || input.pressed('M')) {
    if (!tick._mHeld) {
      game.sound.ensure();
      game.sound.toggleMute();
      tick._mHeld = true;
    }
  } else {
    tick._mHeld = false;
  }
  if (input.pressed('r') || input.pressed('R')) {
    if (!tick._rHeld) {
      game.startRace();
      tick._rHeld = true;
      return;
    }
  } else {
    tick._rHeld = false;
  }
  if (game.phase === 'paused') return;
  game.update(dt, input);
  updateCamera(dt);
}

function inside(click, rect) {
  return click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h;
}

function render() {
  const view = {
    camX: camera.x,
    camY: camera.y,
    scale: 1,
    width: canvas.width,
    height: canvas.height,
  };
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (game.phase === 'title') {
    drawWorld(ctx, view, game);
    titleButton = drawTitle(ctx, game, view, { x: input.mouseX, y: input.mouseY });
    return;
  }
  drawWorld(ctx, view, game);
  drawHUD(ctx, game, view);
  if (game.phase === 'paused') drawPaused(ctx, view);
  if (game.phase === 'finished') {
    resultsButton = drawResults(ctx, game, view, { x: input.mouseX, y: input.mouseY });
  }
}

requestAnimationFrame(frame);

// Staging hook for screenshots: poses a real, running game state without
// touching the shipped controls. window.DUSKLINE is the game's own debug API.
window.DUSKLINE = {
  game,
  stage(scene, opts = {}) {
    const p = game.player;
    if (scene === 'race' || scene === 'corner') {
      game.phase = 'racing';
      game.raceTime = opts.time ?? 74.3;
      p.lap = opts.lap ?? 2;
      p.lapStart = game.raceTime - (opts.lapTime ?? 41.2);
      game.bestLap = opts.best ?? 58.412;
      const idx = Math.floor((opts.progress ?? (scene === 'corner' ? 0.62 : 0.18)) * TRACK_LENGTH);
      const c = CENTRELINE[idx];
      const h = headingAt(idx);
      p.x = c[0];
      p.y = c[1];
      p.heading = h;
      p.speed = opts.speed ?? 480;
      p.sampleIndex = idx;
      p.progress = idx / TRACK_LENGTH;
      p.totalProgress = (p.lap - 1) + p.progress;
      p.checkpointsHit = new Set([0.25, 0.5, 0.75].filter((cp) => cp < p.progress));
      // Scatter the AI cars just ahead and behind for a busy frame.
      game.cars.forEach((car, i) => {
        if (car.isPlayer) return;
        const off = [-30, 36, 70][i % 3];
        const j = (idx + off + TRACK_LENGTH) % TRACK_LENGTH;
        const q = CENTRELINE[j];
        const hh = headingAt(j);
        car.x = q[0] + Math.cos(hh + Math.PI / 2) * (i % 2 === 0 ? -20 : 24);
        car.y = q[1] + Math.sin(hh + Math.PI / 2) * (i % 2 === 0 ? -20 : 24);
        car.heading = hh;
        car.speed = 430 + i * 18;
        car.sampleIndex = j;
        car.progress = j / TRACK_LENGTH;
        car.lap = p.lap;
        car.totalProgress = (car.lap - 1) + car.progress;
      });
      camera.x = p.x;
      camera.y = p.y;
      game.updateStandings();
      if (scene === 'corner') {
        // Lay down fresh skid marks through the corner for the shot.
        for (let k = 0; k < 26; k++) {
          const j = (idx - 40 + k * 2 + TRACK_LENGTH) % TRACK_LENGTH;
          const a = CENTRELINE[j];
          const b = CENTRELINE[(j + 2) % TRACK_LENGTH];
          game.skids.push({ x1: a[0] + 14, y1: a[1] - 8, x2: b[0] + 14, y2: b[1] - 8, alpha: 0.55 });
        }
        game.smoke.push({ x: p.x - 30, y: p.y + 16, r: 18, alpha: 0.7 });
        game.smoke.push({ x: p.x - 48, y: p.y + 22, r: 26, alpha: 0.5 });
      }
    } else if (scene === 'countdown') {
      game.startRace();
    } else if (scene === 'finish') {
      game.phase = 'racing';
      game.raceTime = 182.736;
      game.bestLap = 57.921;
      p.lap = 3;
      p.lapStart = game.raceTime - 57.921;
      const idx = Math.floor(0.985 * TRACK_LENGTH);
      const c = CENTRELINE[idx];
      p.x = c[0];
      p.y = c[1];
      p.heading = headingAt(idx);
      p.speed = 520;
      p.sampleIndex = idx;
      p.progress = idx / TRACK_LENGTH;
      p.totalProgress = (p.lap - 1) + p.progress;
      p.checkpointsHit = new Set([0.25, 0.5, 0.75]);
      game.cars.forEach((car, i) => {
        if (car.isPlayer) return;
        const j = (idx - 90 - i * 60 + TRACK_LENGTH) % TRACK_LENGTH;
        const q = CENTRELINE[j];
        car.x = q[0];
        car.y = q[1];
        car.heading = headingAt(j);
        car.speed = 470;
        car.sampleIndex = j;
        car.progress = j / TRACK_LENGTH;
        car.lap = 3;
        car.totalProgress = (car.lap - 1) + car.progress;
      });
      camera.x = p.x;
      camera.y = p.y;
      game.updateStandings();
      // Drive the player across the line so the results screen is real.
      game.showMessage('FINISH!', 2.5);
    }
    return game.phase;
  },
};
