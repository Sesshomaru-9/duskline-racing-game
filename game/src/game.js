// Race state: the countdown, laps, positions, timing, skid marks and smoke.
// Owns the four cars and turns raw physics into a race.

import { Car } from './physics.js';
import { AI_DRIVERS, driveAI, gridSlot, pointOnTrack, headingOnTrack } from './ai.js';
import { CENTRELINE, TRACK_LENGTH, CHECKPOINTS } from './track.js';
import { SoundEngine } from './audio.js';

export const TOTAL_LAPS = 3;
const PLAYER_COLOR = '#ffb020';

export class Game {
  constructor() {
    this.phase = 'title'; // title | countdown | racing | paused | finished
    this.time = 0;
    this.raceTime = 0;
    this.countdownStep = 0;
    this.countdownT = 0;
    this.totalLaps = TOTAL_LAPS;
    this.bestLap = null;
    this.message = '';
    this.messageT = 0;
    this.cars = [];
    this.player = null;
    this.playerPosition = 4;
    this.standings = [];
    this.skids = [];
    this.smoke = [];
    this.sound = new SoundEngine();
    this.pausedFrom = null;
    this.buildGrid();
    this.updateStandings();
  }

  buildGrid() {
    this.cars = [];
    // Player starts last (grid slot 3), the three AI cars ahead.
    const order = [...AI_DRIVERS, { name: 'YOU', color: PLAYER_COLOR, topSpeed: 625, skill: 1, isPlayer: true }];
    order.forEach((d, i) => {
      const slot = gridSlot(i);
      const startIndex = (TRACK_LENGTH - slot.back) % TRACK_LENGTH;
      const p = pointOnTrack(startIndex);
      const h = headingOnTrack(startIndex);
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const car = new Car({
        x: p[0] + nx * slot.lateral,
        y: p[1] + ny * slot.lateral,
        heading: h,
        color: d.color,
        name: d.name,
        isPlayer: !!d.isPlayer,
        topSpeed: d.topSpeed,
      });
      car.number = d.isPlayer ? '1' : String(i + 2);
      car.sampleIndex = startIndex;
      car.progress = startIndex / TRACK_LENGTH;
      car.lapStart = 0;
      this.cars.push(car);
      if (car.isPlayer) this.player = car;
    });
  }

  startRace() {
    this.buildGrid();
    this.phase = 'countdown';
    this.countdownStep = 0;
    this.countdownT = 0;
    this.raceTime = 0;
    this.bestLap = null;
    this.skids = [];
    this.smoke = [];
    this.message = '';
    this.sound.ensure();
    this.sound.countdownBeep();
  }

  update(dt, input) {
    this.time += dt;
    if (this.messageT > 0) {
      this.messageT -= dt;
      if (this.messageT <= 0) this.message = '';
    }

    if (this.phase === 'countdown') {
      this.countdownT += dt;
      const step = Math.floor(this.countdownT / 0.8);
      if (step !== this.countdownStep && step < 3) {
        this.countdownStep = step;
        this.sound.countdownBeep();
      }
      if (this.countdownT >= 2.4) {
        this.phase = 'racing';
        this.countdownStep = 3;
        this.sound.goBeep();
        this.showMessage('GO!', 1.0);
      }
      return;
    }

    if (this.phase !== 'racing') return;
    this.raceTime += dt;

    // Player.
    const p = this.player;
    const prevX = p.x;
    const prevY = p.y;
    const prevProgress = p.progress;
    p.update(dt, {
      throttle: input.throttle,
      brake: input.brake,
      steer: input.steer,
      handbrake: input.handbrake,
    });
    this.recordLapProgress(p, prevProgress);
    this.leaveMarks(p, prevX, prevY);

    // AI drivers.
    for (const car of this.cars) {
      if (car.isPlayer) continue;
      const driver = AI_DRIVERS.find((d) => d.name === car.name);
      const px = car.x;
      const py = car.y;
      const prevProgress = car.progress;
      const aiInput = driveAI(car, driver, dt, this.player.totalProgress);
      car.update(dt, aiInput);
      this.recordLapProgress(car, prevProgress);
      this.leaveMarks(car, px, py);
    }

    this.updateStandings();
    this.sound.update(p.kmh / 260, p.drifting, true);

    // Wrong-way warning for the player.
    const expected = (p.sampleIndex + 4) % TRACK_LENGTH;
    const behind = (p.sampleIndex - 4 + TRACK_LENGTH) % TRACK_LENGTH;
    const dAhead = Math.hypot(CENTRELINE[expected][0] - p.x, CENTRELINE[expected][1] - p.y);
    const dBehind = Math.hypot(CENTRELINE[behind][0] - p.x, CENTRELINE[behind][1] - p.y);
    p.wrongWay = dBehind < dAhead - 30 && p.speed > 30;
    if (p.wrongWay && this.message !== 'WRONG WAY!') this.showMessage('WRONG WAY!', 1.2);

    // Finish: once every car has finished, or the player has, show results
    // after a short delay so the player sees the flag.
    if (this.player.finished && this.phase === 'racing') {
      this.phase = 'finished';
      this.sound.finishFanfare();
    }
  }

  recordLapProgress(car, before) {
    car.totalProgress = (car.lap - 1) + car.progress;
    for (const cp of CHECKPOINTS) {
      if (before < cp && car.progress >= cp) car.checkpointsHit.add(cp);
    }
    // Crossing the line: progress wraps from near 1 to near 0 while moving.
    if (before > 0.92 && car.progress < 0.08 && car.checkpointsHit.size === CHECKPOINTS.length) {
      const lapTime = this.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = this.raceTime;
      car.checkpointsHit.clear();
      car.lap++;
      if (car.isPlayer) {
        if (!this.bestLap || lapTime < this.bestLap) this.bestLap = lapTime;
        if (car.lap > this.totalLaps) {
          car.finished = true;
          car.finishTime = this.raceTime;
          car.lap = this.totalLaps;
          this.showMessage('FINISH!', 2.5);
          this.sound.lapChime();
        } else {
          this.showMessage(car.lap === this.totalLaps ? 'FINAL LAP!' : `LAP ${car.lap}`, 1.6);
          this.sound.lapChime();
        }
      } else if (car.lap > this.totalLaps && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
        car.lap = this.totalLaps;
      }
      car.totalProgress = (car.lap - 1) + car.progress;
    }
  }

  leaveMarks(car, prevX, prevY) {
    if (!car.drifting || Math.abs(car.speed) < 120) return;
    const rear = 18;
    const fx = Math.cos(car.heading);
    const fy = Math.sin(car.heading);
    for (const side of [-1, 1]) {
      const px = -fy * side * 12;
      const py = fx * side * 12;
      this.skids.push({
        x1: prevX - fx * rear + px,
        y1: prevY - fy * rear + py,
        x2: car.x - fx * rear + px,
        y2: car.y - fy * rear + py,
        alpha: 0.55,
      });
    }
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
    // Fade old marks slowly.
    for (let i = 0; i < this.skids.length; i += 7) {
      this.skids[i].alpha = Math.max(0.12, this.skids[i].alpha - 0.0004);
    }
    if (Math.random() < 0.5) {
      this.smoke.push({ x: car.x - fx * rear, y: car.y - fy * rear, r: 6 + Math.random() * 8, alpha: 0.8 });
    }
    if (this.smoke.length > 120) this.smoke.splice(0, this.smoke.length - 120);
    for (const s of this.smoke) {
      s.r += 0.35;
      s.alpha -= 0.012;
    }
    this.smoke = this.smoke.filter((s) => s.alpha > 0);
  }

  updateStandings() {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    this.playerPosition = sorted.indexOf(this.player) + 1;
    const leader = sorted[0];
    this.standings = sorted.map((car) => {
      let gap = '';
      if (car === leader) gap = car.finished ? 'FIN' : 'LEADER';
      else if (car.finished) gap = `+${(car.finishTime - leader.finishTime).toFixed(1)}s`;
      else gap = `-${((leader.totalProgress - car.totalProgress) * 100).toFixed(0)}%`;
      return { name: car.name, isPlayer: car.isPlayer, gap };
    });
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageT = seconds;
  }

  togglePause() {
    if (this.phase === 'racing') {
      this.pausedFrom = 'racing';
      this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = this.pausedFrom || 'racing';
    }
  }
}
