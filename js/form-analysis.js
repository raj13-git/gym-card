// Form check: turns tracked joints into angles, reps and plain results. No page code here, so it can be tested alone.
// A frame is {t, p}: seconds, and the 33 MediaPipe points in pixels as {x, y, v} where v is how sure the tracker is.

// ===== Joints and angles =====
const J = {
  L: { ear: 7, sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27, toe: 31 },
  R: { ear: 8, sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28, toe: 32 },
};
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
export const sideOf = (p, s) => Object.fromEntries(Object.entries(J[s]).map(([k, i]) => [k, p[i]]));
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

// ===== The exercises =====
// view: where the camera stands. low: done on the floor. need: joints that must be seen. main: the three joints of the angle on screen.
// work: how far into a rep the lifter is. gate: where a rep starts, ends, and how far it must go to count.
// open: the rep is finished at its far end, so the video may stop there. fromRest: only count after a real start.
// checks: ok(rep), what to write when reps pass or miss, and a short cue to say live.
const LEG = ['hip', 'kn', 'an'], ARM = ['sh', 'el', 'wr'], HIP = ['sh', 'hip', 'kn'];
const bent = (m) => 180 - m.elbow;
const longArms = (least, words) => ({
  title: 'Full stretch',
  ok: (r) => r.maxElbow >= least,
  yes: 'started from nearly straight arms.',
  no: 'started with the arms still bent, so part of the lift was missed.',
  cue: words,
});
const steady = (most) => ({
  title: 'Body',
  ok: (r) => r.swing <= most,
  yes: 'kept the upper body steady.',
  no: 'used some swing of the upper body.',
  cue: 'Keep your body still',
});
const elbowStill = {
  title: 'Elbows',
  ok: (r) => r.armMove <= 35,
  yes: 'kept the elbows close to one place.',
  no: 'let the elbows move a lot.',
  cue: 'Keep your elbows by your sides',
};
export const LIFTS = {
  squat: {
    name: 'Squat',
    group: 'Legs',
    view: 'side',
    need: HIP.concat('an'),
    main: LEG,
    work: (m) => 180 - m.knee,
    gate: { on: 42, off: 28, min: 55 },
    rep: (m) => m.depth > -.82, // walking bends the knee too, but then the hip stays high
    goal: (m) => m.depth >= -.12,
    checks: [{
      title: 'Depth',
      ok: (r) => r.depth >= -.12,
      yes: 'got to about parallel, with the hip level with the knee.',
      no: 'stayed above parallel, with the hip higher than the knee.',
      cue: 'Go a bit lower',
    }],
    show: [['Knee angle at the bottom', (r) => r.knee], ['Forward lean at the bottom', (r) => r.lean]],
  },
  lunge: {
    name: 'Lunge or split squat',
    group: 'Legs',
    view: 'side',
    need: HIP.concat('an'),
    main: LEG,
    work: (m) => 180 - m.kneeAny,
    gate: { on: 50, off: 34, min: 60 },
    rep: (m) => m.depthAny > -.82,
    goal: (m) => m.kneeAny <= 105,
    checks: [{
      title: 'Depth',
      ok: (r) => r.kneeAny <= 108,
      yes: 'bent the knee to about a right angle.',
      no: 'stayed quite high.',
      cue: 'Go a bit lower',
    }, {
      title: 'Body',
      ok: (r) => r.lean <= 35,
      yes: 'kept the upper body fairly upright.',
      no: 'leaned far forward.',
      cue: 'Keep your chest up',
    }],
    show: [['Smallest knee angle', (r) => r.kneeAny]],
  },
  legpress: {
    name: 'Leg press',
    group: 'Legs',
    view: 'side',
    need: LEG,
    main: LEG,
    work: (m) => 180 - m.knee,
    gate: { on: 55, off: 38, min: 62 },
    goal: (m) => m.knee <= 100,
    checks: [{
      title: 'Depth',
      ok: (r) => r.knee <= 102,
      yes: 'bent the knees to about a right angle.',
      no: 'were short, with the knees not bending much.',
      cue: 'Bring the weight a bit lower',
    }],
    show: [['Knee angle at the bottom', (r) => r.knee]],
    limit: 'The machine can hide your legs. It cannot see if your lower back lifts off the pad.',
  },
  rdl: {
    name: 'Deadlift or Romanian deadlift',
    group: 'Legs',
    view: 'side',
    need: HIP.concat('an'),
    main: HIP,
    work: (m) => 180 - m.hip,
    gate: { on: 40, off: 24, min: 50 },
    goal: (m) => m.hip <= 110,
    checks: [{
      title: 'Hips',
      ok: (r) => r.hip <= 118,
      yes: 'pushed the hips back well.',
      no: 'did not hinge far at the hips.',
      cue: 'Push your hips further back',
    }, {
      title: 'Knees',
      ok: (r) => r.minKnee >= 100,
      yes: 'kept the knees from bending too much.',
      no: 'had a lot of knee bend, closer to a squat.',
      cue: 'Bend your knees less',
    }],
    show: [['Hip angle at the bottom', (r) => r.hip], ['Knee angle', (r) => r.minKnee]],
    limit: 'It cannot see a rounded back, so ask someone to look at that, or watch your video.',
  },
  thrust: {
    name: 'Hip thrust or glute bridge',
    low: true,
    group: 'Legs',
    view: 'side',
    need: HIP,
    main: HIP,
    work: (m) => m.hip,
    gate: { on: 150, off: 140, min: 153 },
    open: true,
    fromRest: true,
    rep: (m) => m.lean > 45,
    goal: (m) => m.hip >= 162,
    checks: [{
      title: 'Top position',
      ok: (r) => r.hip >= 162,
      yes: 'got the hips up in line with the body.',
      no: 'stopped before the hips were fully up.',
      cue: 'Push your hips all the way up',
    }],
    show: [['Hip angle at the top', (r) => r.hip]],
  },
  pushup: {
    name: 'Push-up',
    low: true,
    group: 'Push',
    view: 'side',
    need: ARM.concat('hip', 'an'),
    main: ARM,
    work: bent,
    gate: { on: 50, off: 32, min: 58 },
    rep: (m) => m.lean > 45,
    goal: (m) => m.elbow <= 100,
    checks: [{
      title: 'Depth',
      ok: (r) => r.elbow <= 105,
      yes: 'went down until the elbows were about a right angle.',
      no: 'were short, with the elbows not bending much.',
      cue: 'Go a bit lower',
    }, {
      title: 'Body line',
      ok: (r) => r.minBody >= 152,
      yes: 'kept the body in one line.',
      no: 'let the hips drop or stick up.',
      cue: 'Keep your body in one straight line',
    }],
    show: [['Elbow angle at the bottom', (r) => r.elbow]],
  },
  bench: {
    name: 'Bench or chest press',
    group: 'Push',
    view: 'side',
    need: ARM,
    main: ARM,
    work: bent,
    gate: { on: 60, off: 38, min: 66 },
    goal: (m) => m.elbow <= 100,
    checks: [{
      title: 'Depth',
      ok: (r) => r.elbow <= 105,
      yes: 'brought the weight down until the elbows were about a right angle or less.',
      no: 'stopped high, with the elbows not bending much.',
      cue: 'Bring the weight a bit lower',
    }, longArms(145, 'Straighten your arms more at the top')],
    show: [['Elbow angle at the bottom', (r) => r.elbow]],
    limit: 'Plates and the bench can hide your arms. Film from the side, level with the bench.',
  },
  press: {
    name: 'Shoulder press',
    group: 'Push',
    view: 'any',
    need: ARM.concat('hip'),
    main: ARM,
    work: (m) => m.up > .1 ? m.elbow : 60,
    gate: { on: 138, off: 115, min: 140 },
    open: true,
    goal: (m) => m.up > .1 && m.elbow >= 155,
    checks: [{
      title: 'Top position',
      ok: (r) => r.elbow >= 155,
      yes: 'reached nearly straight arms.',
      no: 'stopped before the arms were nearly straight.',
      cue: 'Push all the way up',
    }, {
      title: 'Body',
      ok: (r) => r.maxLean <= 18,
      yes: 'kept the upper body close to upright.',
      no: 'had a clear lean of the upper body.',
      cue: 'Do not lean back',
    }],
    show: [['Elbow angle at the top', (r) => r.elbow]],
  },
  raise: {
    name: 'Lateral raise',
    group: 'Push',
    view: 'front',
    need: ['sh', 'el', 'hip'],
    main: ['hip', 'sh', 'el'],
    work: (m) => m.arm,
    gate: { on: 48, off: 32, min: 55 },
    goal: (m) => m.arm >= 75,
    checks: [{
      title: 'Height',
      ok: (r) => r.arm >= 72,
      yes: 'got the elbows to about shoulder height.',
      no: 'stopped below shoulder height.',
      cue: 'Lift to shoulder height',
    }, steady(14)],
    show: [['Arm angle at the top', (r) => r.arm]],
  },
  row: {
    name: 'Row',
    group: 'Pull',
    view: 'side',
    need: ARM.concat('hip'),
    main: ARM,
    work: bent,
    gate: { on: 58, off: 38, min: 66 },
    goal: (m) => m.elbow <= 100,
    checks: [
      {
        title: 'Pull',
        ok: (r) => r.elbow <= 108,
        yes: 'pulled the elbows well back.',
        no: 'were short, with the elbows not going back far.',
        cue: 'Pull your elbows further back',
      },
      longArms(142, 'Let your arms go long at the start'),
      steady(22),
    ],
    show: [['Elbow angle at the end of the pull', (r) => r.elbow]],
    limit: 'It cannot see a rounded back.',
  },
  pull: {
    name: 'Pull-up or lat pulldown',
    group: 'Pull',
    view: 'any',
    need: ARM.concat('hip'),
    main: ARM,
    work: bent,
    gate: { on: 65, off: 42, min: 75 },
    goal: (m) => m.elbow <= 85,
    checks: [
      {
        title: 'Pull',
        ok: (r) => r.elbow <= 90,
        yes: 'pulled far enough, with the elbows well bent.',
        no: 'were short, with the elbows not bending enough.',
        cue: 'Pull a bit further',
      },
      longArms(145, 'Start from long arms'),
      steady(25),
    ],
    show: [['Elbow angle at the end of the pull', (r) => r.elbow]],
  },
  curl: {
    name: 'Biceps curl',
    group: 'Arms',
    view: 'side',
    need: ARM.concat('hip'),
    main: ARM,
    work: bent,
    gate: { on: 70, off: 45, min: 80 },
    goal: (m) => m.elbow <= 65,
    checks: [
      {
        title: 'Top position',
        ok: (r) => r.elbow <= 70,
        yes: 'curled all the way up.',
        no: 'stopped before the top.',
        cue: 'Curl a bit higher',
      },
      longArms(142, 'Lower all the way down'),
      steady(15),
      elbowStill,
    ],
    show: [['Elbow angle at the top', (r) => r.elbow]],
  },
  pushdown: {
    name: 'Triceps pushdown',
    group: 'Arms',
    view: 'side',
    need: ARM.concat('hip'),
    main: ARM,
    work: (m) => m.elbow,
    gate: { on: 135, off: 115, min: 140 },
    open: true,
    fromRest: true,
    rep: (m) => m.up < 0,
    goal: (m) => m.elbow >= 155,
    checks: [{
      title: 'Bottom position',
      ok: (r) => r.elbow >= 155,
      yes: 'reached nearly straight arms.',
      no: 'stopped before the arms were straight.',
      cue: 'Push all the way down',
    }, elbowStill],
    show: [['Elbow angle at the bottom', (r) => r.elbow]],
  },
  situp: {
    name: 'Sit-up',
    low: true,
    group: 'Core',
    view: 'side',
    need: HIP,
    main: HIP,
    work: (m) => 180 - m.hip,
    gate: { on: 82, off: 66, min: 92 },
    goal: (m) => m.hip <= 78,
    checks: [{
      title: 'Range',
      ok: (r) => r.hip <= 80,
      yes: 'came up fully.',
      no: 'stopped partway up.',
      cue: 'Come up a bit further',
    }],
    show: [['Hip angle at the top', (r) => r.hip]],
    limit: 'Small crunches move too little to count. Use this for full sit-ups.',
  },
  plank: {
    name: 'Plank',
    low: true,
    group: 'Core',
    view: 'side',
    need: ['sh', 'hip', 'an'],
    main: ['sh', 'hip', 'an'],
    work: () => 0,
    gate: { on: 1, off: 1, min: 1 },
    hold: (m) => m.lean > 55 && m.body >= 155,
    goal: (m) => m.lean > 55 && m.body >= 155,
    checks: [],
    show: [],
  },
};

// ===== One frame =====
// the side of the body the camera sees best over the whole video
export function nearSide(frames, lift) {
  const s = (k) =>
    frames.reduce((a, f) => a + (f.p ? LIFTS[lift].need.reduce((b, j) => b + f.p[J[k][j]].v, 0) : 0), 0);
  return s('L') >= s('R') ? 'L' : 'R';
}
export function measure(p, side, lift) {
  const q = sideOf(p, side), far = sideOf(p, side === 'L' ? 'R' : 'L');
  if (LIFTS[lift].need.some((k) => q[k].v < .5)) return null;
  const torso = dist(q.sh, q.hip) || 1,
    depth = (s) => (s.hip.y - s.kn.y) / (dist(s.hip, s.kn) || 1),
    legs = [q, far].filter((s, i) => !i || LEG.every((k) => s[k].v >= .5));
  return {
    knee: angle(q.hip, q.kn, q.an),
    kneeAny: Math.min(...legs.map((s) => angle(s.hip, s.kn, s.an))),
    hip: angle(q.sh, q.hip, q.kn),
    body: angle(q.sh, q.hip, q.an),
    elbow: angle(q.sh, q.el, q.wr),
    arm: angle(q.hip, q.sh, q.el),
    lean: Math.atan2(Math.abs(q.sh.x - q.hip.x), q.hip.y - q.sh.y) * 180 / Math.PI,
    depth: depth(q),
    depthAny: Math.max(...legs.map(depth)),
    up: (q.sh.y - q.wr.y) / torso,
    wide: Math.abs(p[11].x - p[12].x) / torso,
  };
}
export function effort(points, side, lift) {
  const m = measure(points, side, lift);
  return m ? LIFTS[lift].work(m) : 0;
}
export function onGoal(points, side, lift) {
  const m = measure(points, side, lift);
  return !!m && LIFTS[lift].goal(m);
}

// ===== Standing in the right place =====
const badView = (view, wide) => view === 'side' ? wide > .62 : view === 'front' && wide < .4;
const PART = { sh: 'shoulders', el: 'elbows', wr: 'hands', hip: 'hips', kn: 'knees', an: 'feet' };
// What to change before starting, or '' when the camera can see everything it needs.
export function position(points, width, height, lift) {
  if (!points) return 'Step into the picture';
  const { need, view } = LIFTS[lift],
    q = sideOf(points, nearSide([{ p: points }], lift)),
    inside = (a) => a.x > 0 && a.y > 0 && a.x < width && a.y < height;
  const lost = need.filter((k) => q[k].v < .5 || !inside(q[k]));
  if (lost.length > 2) return 'Step back until your whole body shows';
  if (lost.length) return 'I cannot see your ' + PART[lost.at(-1)] + '. Step back or move the phone';
  const torso = dist(q.sh, q.hip) || 1;
  if (torso / Math.max(width, height) < .1) return 'Come a little closer';
  if (LIFTS[lift].low && q.hip.y - q.sh.y > torso * .8) return 'Get down into the start position';
  const wide = Math.abs(points[11].x - points[12].x) / torso;
  if (badView(view, wide)) return view === 'side' ? 'Turn sideways to the camera' : 'Turn to face the camera';
  return '';
}

// ===== A whole set =====
export function analyse(frames, lift) {
  const L = LIFTS[lift],
    side = nearSide(frames, lift),
    all = frames.map((f) => ({ t: f.t, m: f.p ? measure(f.p, side, lift) : null })),
    seen = all.filter((f) => f.m),
    cover = frames.length ? seen.length / frames.length : 0,
    wrongView = seen.length > 0 && badView(L.view, med(seen.map((f) => f.m.wide)));
  if (L.hold) return { side, cover, wrongView, reps: [], ...held(seen, L) };

  const w = seen.map((f) => L.work(f.m)),
    s = w.map((_, i) => med(w.slice(Math.max(0, i - 1), i + 2))),
    g = L.gate,
    reps = [];
  let r = null, rested = !L.fromRest;
  const close = (i, ended) => {
    if (
      (!L.rep || L.rep(seen[r.top].m)) && s[r.top] >= g.min && seen[i].t - seen[r.a].t >= .3 &&
      (ended || L.open)
    ) reps.push({ ...r, b: i });
    r = null;
  };
  s.forEach((v, i) => {
    if (r && seen[i].t - seen[i - 1].t > 1) { // the tracker lost the lifter in the middle of a rep
      r = null;
      return;
    }
    if (v < g.off) rested = true;
    if (!r) {
      if (v >= g.on && rested) r = { a: i, top: i };
    } else {
      if (v > s[r.top]) r.top = i;
      if (v <= g.off) close(i, true);
    }
  });
  if (r) close(seen.length - 1, false);

  const out = reps.map((rep) => {
    let a = rep.a;
    while (a > 0 && s[a - 1] < s[a] && seen[a].t - seen[a - 1].t < 1) a--;
    const m = seen[rep.top].m, part = seen.slice(a, rep.b + 1).map((f) => f.m);
    const least = (k) => Math.min(...part.map((x) => x[k])), most = (k) => Math.max(...part.map((x) => x[k]));
    return {
      ...m,
      t: seen[rep.top].t,
      down: seen[rep.top].t - seen[a].t,
      minKnee: least('knee'),
      minBody: least('body'),
      maxElbow: most('elbow'),
      maxLean: most('lean'),
      swing: most('lean') - least('lean'),
      armMove: most('arm') - least('arm'),
    };
  });
  return { side, cover, wrongView, reps: out, notes: words(out, L) };
}
// a plank: how long the body stayed in line. Gaps of up to a second are forgiven.
function held(seen, L) {
  let now = 0, best = 0;
  seen.forEach((f, i) => {
    const gap = i ? f.t - seen[i - 1].t : 0;
    now = L.hold(f.m) && gap <= 1 ? now + gap : 0;
    best = Math.max(best, now);
  });
  const secs = Math.floor(best);
  return {
    now: Math.floor(now),
    secs,
    notes: secs
      ? [['Time in line', secs + (secs === 1 ? ' second' : ' seconds') + ' with your body straight.']]
      : [],
  };
}

// ===== Words =====
const deg = (n) => Math.round(n) + '°';
const range = (reps, f) => {
  const x = deg(Math.min(...reps.map(f))), y = deg(Math.max(...reps.map(f)));
  return x === y ? x : x + ' to ' + y;
};
// the first thing to fix in a rep, or '' when it was fine
export const cue = (rep, lift) => {
  const miss = LIFTS[lift].checks.find((c) => !c.ok(rep));
  return miss ? miss.cue : !LIFTS[lift].open && rep.down < .5 ? 'Slower on the way' : '';
};
function words(reps, L) {
  const n = reps.length, out = [];
  if (!n) return out;
  const every = n === 1 ? 'Your rep ' : n === 2 ? 'Both reps ' : 'All ' + n + ' reps ';
  L.checks.forEach((c) => {
    const good = reps.filter(c.ok).length;
    out.push([
      c.title,
      good === n
        ? every + c.yes
        : !good
        ? every + c.no
        : good + ' of ' + n + ' reps ' + c.yes + ' The rest ' + c.no,
    ]);
  });
  L.show.forEach(([title, f]) => out.push([title, range(reps, f)]));
  if (L === LIFTS.squat && n >= 4) {
    const more = (reps.at(-1).lean + reps.at(-2).lean - reps[0].lean - reps[1].lean) / 2;
    if (more >= 8) {
      out.push([
        'Tiring',
        'You leaned about ' + deg(more) + ' more in the last two reps than in the first two.',
      ]);
    }
  }
  const timed = reps.filter((r) => r.down > 0);
  if (timed.length) {
    out.push([
      'First half of the rep',
      'About ' + (timed.reduce((sum, r) => sum + r.down, 0) / timed.length).toFixed(1) + ' seconds a rep.',
    ]);
  }
  return out;
}
