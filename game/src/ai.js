// AI drivers: each follows the racing line with a look-ahead, brakes for
// corners by the curvature ahead, and rubber-bands gently toward the player
// so the field stays close for a whole race instead of spreading out.

import { CENTRELINE, TRACK_LENGTH, curvatureAhead, headingAt, racingLinePoint } from './track.js';

export const AI_DRIVERS = [
  { name: 'VEX', color: '#2dd4bf', topSpeed: 600, skill: 0.97 },
  { name: 'MIRA', color: '#e879f9', topSpeed: 590, skill: 0.94 },
  { name: 'KODA', color: '#a3e635', topSpeed: 580, skill: 0.91 },
];

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Returns the input a driver would feed the car this frame.
export function driveAI(car, driver, dt, playerTotalProgress) {
  const idx = car.sampleIndex;
  // Look further ahead the faster the car goes.
  const lookAhead = Math.round(10 + Math.abs(car.speed) * 0.055);
  const target = racingLinePoint(idx, lookAhead);
  const desiredHeading = Math.atan2(target[1] - car.y, target[0] - car.x);
  const steerError = angleDiff(desiredHeading, car.heading);
  const steer = Math.max(-1, Math.min(1, steerError * 2.4));

  // Corner speed: the sharper the road ahead, the slower the target.
  const curve = curvatureAhead(idx, 30);
  let targetSpeed = driver.topSpeed * driver.skill;
  if (curve > 0.045) targetSpeed = driver.topSpeed * 0.62;
  else if (curve > 0.028) targetSpeed = driver.topSpeed * 0.78;
  else if (curve > 0.015) targetSpeed = driver.topSpeed * 0.9;

  // Rubber-band: a driver far behind the player finds a little extra pace,
  // one far ahead eases off, so the pack never strings out.
  const gap = playerTotalProgress - car.totalProgress;
  if (gap > 0.35) targetSpeed *= 1.06;
  else if (gap < -0.35) targetSpeed *= 0.94;

  // Gentle avoidance: if the car ahead on the same stretch is close, lift.
  const input = { throttle: 0, brake: 0, steer, handbrake: false };
  if (car.speed < targetSpeed) input.throttle = 1;
  else if (car.speed > targetSpeed + 40) input.brake = 0.7;

  // A slow car that has spun to a stop facing the wrong way reverses out.
  if (Math.abs(car.speed) < 25 && Math.abs(steerError) > 2.2) {
    input.throttle = 0;
    input.brake = 1;
    input.steer = -steer;
  }
  return input;
}

// Starting grid: staggered behind the line so the player starts last and
// fights through the field — the fun way round.
export function gridSlot(i) {
  // i = 0 is the front row. Rows are 2 cars wide, ~70 units apart. Back is in
  // centreline samples (~10 units each), so the whole grid sits on the
  // start/finish straight just behind the line.
  const row = Math.floor(i / 2);
  const side = i % 2 === 0 ? -26 : 26;
  return { back: 16 + row * 11, lateral: side };
}

export function headingOnTrack(i) {
  return headingAt(((i % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH);
}

export function pointOnTrack(i) {
  return CENTRELINE[((i % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH];
}
