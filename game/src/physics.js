// Arcade car physics: acceleration, braking, steering that bites harder the
// slower you go, off-track drag, and a handbrake drift that leaves skid marks.
// Speeds are in world units per second; 1 unit ≈ 0.4 km/h on the speedometer.

import { TRACK_HALF_WIDTH, CENTRELINE, TRACK_LENGTH, headingAt, nearestSample } from './track.js';

export const KMH_PER_UNIT = 0.42;

export class Car {
  constructor({ x, y, heading, color, name, isPlayer = false, topSpeed = 620 }) {
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.speed = 0;
    this.color = color;
    this.name = name;
    this.isPlayer = isPlayer;
    this.topSpeed = topSpeed;
    // Drift state: lateral slide velocity in the car's own frame.
    this.slide = 0;
    this.drifting = false;
    this.onTrack = true;
    this.offTrackTime = 0;
    // Race progress.
    this.sampleIndex = 0;
    this.progress = 0;
    this.lap = 1;
    this.totalProgress = 0;
    this.checkpointsHit = new Set();
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.wrongWay = false;
  }

  placeAtStart(sampleIndex, lateralOffset) {
    const p = nearestSamplePoint(sampleIndex);
    const h = headingOf(sampleIndex);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    this.x = p[0] + nx * lateralOffset;
    this.y = p[1] + ny * lateralOffset;
    this.heading = h;
    this.sampleIndex = sampleIndex;
    this.progress = sampleIndex / TRACK_LENGTH;
    this.speed = 0;
    this.slide = 0;
  }

  // input: { throttle 0..1, brake 0..1, steer -1..1, handbrake bool }
  update(dt, input) {
    const sample = nearestSample(this.x, this.y);
    this.sampleIndex = sample.index;
    this.progress = sample.progress;
    this.onTrack = sample.dist <= TRACK_HALF_WIDTH + 6;
    if (!this.onTrack) this.offTrackTime += dt;
    else this.offTrackTime = 0;

    const grip = this.onTrack ? 1 : 0.45;
    const maxSpeed = this.topSpeed * (this.onTrack ? 1 : 0.55);

    if (input.throttle > 0) {
      // Acceleration fades as the car nears its top speed.
      const pull = 1 - Math.max(0, this.speed) / maxSpeed;
      this.speed += 400 * pull * input.throttle * dt * grip;
    }
    if (input.brake > 0) {
      if (this.speed > 20) this.speed -= 780 * input.brake * dt;
      else this.speed -= 220 * input.brake * dt; // reverse
    }
    if (input.throttle <= 0 && input.brake <= 0) {
      // Coast-down drag, stronger off track.
      this.speed -= this.speed * (this.onTrack ? 0.25 : 0.9) * dt;
    }
    if (this.speed < -160) this.speed = -160;
    if (this.speed > maxSpeed) this.speed = Math.max(maxSpeed, this.speed - 500 * dt);

    // Steering: full lock at low speed, less at high speed, and weaker in reverse.
    const speedFactor = Math.min(1, Math.abs(this.speed) / 220);
    const steerAuthority = (2.6 - 1.5 * speedFactor) * grip;
    const dir = this.speed >= 0 ? 1 : -1;
    this.heading += input.steer * steerAuthority * dt * dir * Math.min(1, Math.abs(this.speed) / 60 + 0.15);

    // Drift: handbrake (or a hard steer at speed) breaks rear grip; the car
    // keeps some sideways velocity and scrubs speed.
    const wantDrift = input.handbrake && Math.abs(this.speed) > 180;
    const hardSteer = Math.abs(input.steer) > 0.85 && Math.abs(this.speed) > 380;
    this.drifting = wantDrift || hardSteer;
    if (this.drifting) {
      this.slide += input.steer * 260 * dt;
      this.speed -= Math.abs(this.slide) * 0.35 * dt * 60 * 0.016;
      this.speed *= 1 - 0.25 * dt;
    } else {
      this.slide *= Math.max(0, 1 - 8 * dt);
    }
    if (this.slide > 190) this.slide = 190;
    if (this.slide < -190) this.slide = -190;

    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const px = -fy;
    const py = fx;
    this.x += (fx * this.speed + px * this.slide) * dt;
    this.y += (fy * this.speed + py * this.slide) * dt;
  }

  get kmh() {
    return Math.abs(this.speed) * KMH_PER_UNIT;
  }

  get speedKmhSigned() {
    return this.speed * KMH_PER_UNIT;
  }
}

// Helpers kept local so physics never reaches back into the track module's
// internals beyond the public centreline.
function nearestSamplePoint(i) {
  return CENTRELINE[((i % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH];
}

function headingOf(i) {
  return headingAt(((i % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH);
}
