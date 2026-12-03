// Sunset Circuit: the track Duskline Racing is raced on.
// A closed Catmull-Rom spline through hand-placed control points, sampled into a
// dense centreline. Everything lap, AI and off-track related reads from here.

export const TRACK_HALF_WIDTH = 58;
export const WORLD_WIDTH = 4200;
export const WORLD_HEIGHT = 3100;

// Control points, in world coordinates. The start/finish straight is the long
// run along the bottom (points 0..2); the top-right hairpin and the top S-curves
// are the places that reward braking early.
const CONTROL_POINTS = [
  [768, 2432], [1440, 2496], [2160, 2400], [2800, 2208], [3280, 1840],
  [3552, 1360], [3488, 832], [3040, 528], [2480, 608], [2080, 480],
  [1600, 608], [1120, 480], [672, 768], [480, 1280], [528, 1840],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Dense centreline: one sample roughly every 6 world units.
export function buildCentreline() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  const perSegment = 42;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      pts.push(catmullRom(p0, p1, p2, p3, s / perSegment));
    }
  }
  return pts;
}

export const CENTRELINE = buildCentreline();
export const TRACK_LENGTH = CENTRELINE.length;

// Heading of the centreline at sample i (radians).
export function headingAt(i) {
  const a = CENTRELINE[i];
  const b = CENTRELINE[(i + 1) % TRACK_LENGTH];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// Curvature ahead of sample i, sampled over a look-ahead window: 0 on a
// straight, up to ~1 on the hairpin. The AI brakes on this; the player feels it.
export function curvatureAhead(i, window = 26) {
  let total = 0;
  let prev = headingAt(i);
  for (let k = 1; k <= window; k++) {
    const h = headingAt((i + k) % TRACK_LENGTH);
    let d = h - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    total += Math.abs(d);
    prev = h;
  }
  return total / window;
}

// Nearest centreline sample to (x, y), with a coarse stride first so a full
// scan is cheap. Returns { index, dist, progress } where progress is 0..1.
export function nearestSample(x, y) {
  let best = 0;
  let bestD = Infinity;
  const stride = 8;
  for (let i = 0; i < TRACK_LENGTH; i += stride) {
    const p = CENTRELINE[i];
    const dx = p[0] - x;
    const dy = p[1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  for (let k = -stride; k <= stride; k++) {
    const i = (best + k + TRACK_LENGTH) % TRACK_LENGTH;
    const p = CENTRELINE[i];
    const dx = p[0] - x;
    const dy = p[1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD), progress: best / TRACK_LENGTH };
}

// The racing line: centreline pulled toward the inside of each corner, so the
// AI takes a believable line instead of hugging the middle.
export function racingLinePoint(i, lookAhead = 0) {
  const idx = (i + lookAhead) % TRACK_LENGTH;
  const p = CENTRELINE[idx];
  const h = headingAt(idx);
  const curve = curvatureAhead(idx, 14);
  // Sign of the turn: compare headings a little ahead and behind.
  const ahead = headingAt((idx + 10) % TRACK_LENGTH);
  const behind = headingAt((idx - 10 + TRACK_LENGTH) % TRACK_LENGTH);
  let turn = ahead - behind;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  const side = turn >= 0 ? 1 : -1;
  const offset = Math.min(30, curve * 260) * side;
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  return [p[0] + nx * offset, p[1] + ny * offset];
}

// Checkpoint fractions of a lap; a lap only counts once all are passed.
export const CHECKPOINTS = [0.25, 0.5, 0.75];
