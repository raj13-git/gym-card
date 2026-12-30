// Form check: turns tracked joints into angles, reps and plain results. No page code here, so it can be tested alone.
// A frame is {t, p}: seconds, and the 33 MediaPipe points in pixels as {x, y, v} where v is how sure the tracker is.
export const LIFTS = {
  squat: { name: 'Squat', side: 1 },
  rdl: { name: 'Romanian deadlift', side: 1 },
  press: { name: 'Shoulder press', side: 0 },
};
const J = {
  L: { ear: 7, sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27, toe: 31 },
  R: { ear: 8, sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28, toe: 32 },
};
export const angle = (a, b, c) => {
  const u = Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x),
    d = Math.abs(u * 180 / Math.PI) % 360;
  return d > 180 ? 360 - d : d;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  med = (a) => {
    const s = [...a].sort((x, y) => x - y);
    return s.length ? s[s.length >> 1] : 0;
  };
const NEED = {
  squat: ['sh', 'hip', 'kn', 'an'],
  rdl: ['sh', 'hip', 'kn', 'an'],
  press: ['sh', 'el', 'wr', 'hip'],
};
// the side of the body the camera sees best over the whole video
export function nearSide(frames, lift) {
  const s = (k) =>
    frames.reduce((a, f) => a + (f.p ? NEED[lift].reduce((b, j) => b + f.p[J[k][j]].v, 0) : 0), 0);
  return s('L') >= s('R') ? 'L' : 'R';
}
export function measure(p, side, lift) {
  const q = {};
  for (const k in J[side]) q[k] = p[J[side][k]];
  if (NEED[lift].some((k) => q[k].v < .5)) return null;
  const lean = Math.atan2(Math.abs(q.sh.x - q.hip.x), q.hip.y - q.sh.y) * 180 / Math.PI,
    torso = dist(q.sh, q.hip) || 1;
  return {
    knee: angle(q.hip, q.kn, q.an),
    hip: angle(q.sh, q.hip, q.kn),
    elbow: angle(q.sh, q.el, q.wr),
    lean,
    depth: (q.hip.y - q.kn.y) / (dist(q.hip, q.kn) || 1),
    up: (q.sh.y - q.wr.y) / torso,
    wide: Math.abs(p[11].x - p[12].x) / torso,
  };
}
// how far into a rep the lifter is: big means deep in the squat or hinge, or arms locked out overhead
const WORK = {
  squat: (m) => 180 - m.knee,
  rdl: (m) => 180 - m.hip,
  press: (m) => m.up > .1 ? m.elbow : 60,
};
// Walking bends the knee too, but then the hip stays high, so that is not a squat.
const isRep = (m, lift) => lift !== 'squat' || m.depth > -.82;
export function effort(points, side, lift) {
  const m = measure(points, side, lift);
  return m ? WORK[lift](m) : 0;
}
const GATE = {
  squat: { on: 42, off: 28, min: 55 },
  rdl: { on: 40, off: 24, min: 50 },
  press: { on: 138, off: 115, min: 140 },
};
export function analyse(frames, lift) {
  const side = nearSide(frames, lift),
    all = frames.map((f) => ({ t: f.t, m: f.p ? measure(f.p, side, lift) : null })),
    seen = all.filter((f) => f.m),
    cover = frames.length ? seen.length / frames.length : 0;
  const w = seen.map((f) => WORK[lift](f.m)),
    s = w.map((_, i) => med(w.slice(Math.max(0, i - 1), i + 2))),
    g = GATE[lift],
    reps = [];
  let r = null;
  const close = (i, ended) => {
    if (
      r && isRep(seen[r.top].m, lift) && s[r.top] >= g.min && seen[i].t - seen[r.a].t >= .3 &&
      (ended || lift === 'press')
    ) {
      reps.push({ ...r, b: i });
    }
    r = null;
  };
  s.forEach((v, i) => {
    if (r && seen[i].t - seen[i - 1].t > 1) {
      r = null;
      return;
    } // the tracker lost the lifter in the middle of a rep
    if (!r) { if (v >= g.on) r = { a: i, top: i }; }
    else {
      if (v > s[r.top]) r.top = i;
      if (v <= g.off) close(i, true);
    }
  });
  if (r) close(seen.length - 1, false);
  const out = reps.map((r) => {
    const m = seen[r.top].m, part = seen.slice(r.a, r.b + 1).map((f) => f.m);
    let a = r.a;
    while (a > 0 && s[a - 1] < s[a] && seen[a].t - seen[a - 1].t < 1) a--;
    return {
      t: seen[r.top].t,
      down: seen[r.top].t - seen[a].t,
      ...m,
      minKnee: Math.min(...part.map((x) => x.knee)),
      lean: lift === 'press' ? Math.max(...part.map((x) => x.lean)) : m.lean,
    };
  });
  return { side, cover, reps: out, front: med(seen.map((f) => f.m.wide)) > .62, notes: words(out, lift) };
}
const deg = (n) => Math.round(n) + '°',
  span = (a, f) => {
    const x = Math.round(Math.min(...a.map(f))), y = Math.round(Math.max(...a.map(f)));
    return x === y ? x + '°' : x + '° to ' + y + '°';
  };
const of = (n, all) =>
  n === all
    ? (all === 1 ? 'Your rep' : 'All ' + all + ' reps')
    : n === 0
    ? (all === 1 ? 'Your rep did not' : 'None of the ' + all + ' reps')
    : n + ' of ' + all + ' reps';
export const deepEnough = (r) => r.depth >= -.12,
  locked = (r) => r.elbow >= 155,
  bentKnees = (r) => r.minKnee < 125,
  leansBack = (r) => r.lean > 18;
function words(a, lift) {
  const n = a.length, o = [];
  if (!n) return o;
  const c = (f) => a.filter(f).length;
  if (lift === 'squat') {
    const d = c(deepEnough);
    o.push([
      'Depth',
      (d ? of(d, n) + ' got' : n === 1 ? 'Your rep stayed above' : 'All ' + n + ' reps stayed above') +
      (d
        ? ' to about parallel, with the hip level with the knee.'
        : ' parallel, with the hip higher than the knee.'),
    ]);
    o.push(['Knee angle at the bottom', span(a, (r) => r.knee)]);
    o.push(['Forward lean at the bottom', span(a, (r) => r.lean)]);
    if (n >= 4) {
      const e = (a.at(-1).lean + a.at(-2).lean - a[0].lean - a[1].lean) / 2;
      if (e >= 8) {
        o.push([
          'Tiring',
          'You leaned about ' + deg(e) + ' more in the last two reps than in the first two.',
        ]);
      }
    }
  }
  if (lift === 'rdl') {
    o.push(['Hip angle at the bottom', span(a, (r) => r.hip)]);
    o.push(['Knee angle', span(a, (r) => r.minKnee)]);
    const k = c(bentKnees);
    o.push([
      'Knees',
      k
        ? of(k, n) + ' had a lot of knee bend, closer to a squat than a hinge.'
        : 'Your knees stayed only a little bent, which is what this lift needs.',
    ]);
  }
  if (lift === 'press') {
    const l = c(locked);
    o.push([
      'Top position',
      (l
        ? of(l, n) + ' reached'
        : n === 1
        ? 'Your rep did not reach'
        : 'None of the ' + n + ' reps reached') + ' nearly straight arms.',
    ]);
    o.push(['Elbow angle at the top', span(a, (r) => r.elbow)]);
    const b = c(leansBack);
    o.push([
      'Body',
      b ? of(b, n) + ' had a clear lean of the upper body.' : 'Your upper body stayed close to upright.',
    ]);
  }
  const t = a.filter((r) => r.down > 0);
  if (t.length) {
    o.push([
      lift === 'press' ? 'Way up' : 'Way down',
      'About ' + (t.reduce((x, r) => x + r.down, 0) / t.length).toFixed(1) + ' seconds a rep.',
    ]);
  }
  return o;
}
export const BONES = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 32],
];
export const MAIN = { squat: ['hip', 'kn', 'an'], rdl: ['sh', 'hip', 'kn'], press: ['sh', 'el', 'wr'] };
export const sideOf = (p, s) => Object.fromEntries(Object.entries(J[s]).map(([k, i]) => [k, p[i]]));
