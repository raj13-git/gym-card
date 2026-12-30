// The moving figure that shows how each exercise goes. It is drawn from joint directions, so it needs no pictures.
// A pose is the direction of each part in degrees, clockwise from straight up:
// [hip to shoulder, hip to knee, knee to ankle, shoulder to elbow, elbow to wrist], then the far leg when it differs.
import { HOT } from './helpers.js';

const SIZE = { torso: 115, thigh: 100, shin: 100, upper: 62, fore: 58, head: 34, foot: 26 };
export const POSES = {
  squat: { hold: 'an', from: [0, 180, 180, 150, 30], to: [38, 85, 210, 120, 10] },
  lunge: { hold: 'an', from: [0, 165, 195, 178, 178, 200, 215], to: [5, 95, 180, 178, 178, 185, 265] },
  legpress: { hold: 'hip', from: [315, 62, 48, 150, 110], to: [315, 5, 90, 150, 110], prop: 'plate' },
  rdl: { hold: 'an', from: [0, 180, 180, 178, 178], to: [75, 165, 183, 180, 180], prop: 'bar' },
  thrust: { hold: 'sh', from: [270, 40, 140, 90, 90], to: [250, 62, 149, 90, 90] },
  pushup: { hold: 'an', from: [68, 248, 248, 185, 185], to: [76, 256, 256, 250, 160], foot: 180 },
  bench: { hold: 'hip', from: [270, 80, 180, 2, 0], to: [270, 80, 180, 95, 350], prop: 'bar' },
  press: { hold: 'an', from: [0, 180, 180, 150, 10], to: [0, 180, 180, 5, 0], prop: 'bar' },
  raise: { hold: 'an', front: true, from: [0, 180, 180, 170, 172], to: [0, 180, 180, 88, 92], prop: 'dot' },
  row: { hold: 'an', from: [60, 160, 192, 180, 180], to: [60, 160, 192, 265, 165], prop: 'bar' },
  pull: { hold: 'wr', from: [0, 178, 200, 2, 0], to: [4, 178, 200, 130, 0], prop: 'bar' },
  curl: { hold: 'an', from: [0, 180, 180, 180, 176], to: [0, 180, 180, 175, 35], prop: 'dot' },
  pushdown: { hold: 'an', from: [8, 178, 184, 178, 70], to: [8, 178, 184, 180, 174], prop: 'dot' },
  situp: { hold: 'hip', from: [270, 42, 138, 60, 280], to: [334, 42, 138, 120, 330] },
  plank: { hold: 'an', from: [78, 258, 258, 180, 90], to: [78, 258, 258, 180, 90], foot: 180 },
};
const step = (from, length, direction) => {
  const r = direction * Math.PI / 180;
  return { x: from.x + length * Math.sin(r), y: from.y - length * Math.cos(r) };
};

// Joints for part k of the way through, 0 to 1. The held joint stays at 0,0.
export function joints(name, k) {
  const pose = POSES[name], a = pose.from.map((v, i) => v + (pose.to[i] - v) * k);
  const hip = { x: 0, y: 0 }, sh = step(hip, SIZE.torso, a[0]), kn = step(hip, SIZE.thigh, a[1]);
  const el = step(sh, SIZE.upper, a[3]);
  const j = {
    hip,
    sh,
    kn,
    an: step(kn, SIZE.shin, a[2]),
    el,
    wr: step(el, SIZE.fore, a[4]),
    head: step(sh, SIZE.head, a[0]),
  };
  j.toe = step(j.an, SIZE.foot, pose.foot ?? a[2] - 90);
  if (a.length > 5) {
    j.kn2 = step(hip, SIZE.thigh, a[5]);
    j.an2 = step(j.kn2, SIZE.shin, a[6]);
  }
  const base = { ...j[pose.hold] };
  for (const key in j) j[key] = { x: j[key].x - base.x, y: j[key].y - base.y };
  return j;
}

// from the front the body has width, and the arms and legs come in pairs
const mirror = (j) => {
  const put = (dx) => (p) => ({ x: dx + Math.sign(dx) * Math.abs(p.x), y: p.y });
  const arm = put(30), leg = put(16), arm2 = put(-30), leg2 = put(-16);
  return [
    { hip: leg(j.hip), sh: arm(j.sh), kn: leg(j.kn), an: leg(j.an), el: arm(j.el), wr: arm(j.wr) },
    { hip: leg2(j.hip), sh: arm2(j.sh), kn: leg2(j.kn), an: leg2(j.an), el: arm2(j.el), wr: arm2(j.wr) },
  ];
};
function box(name) {
  const all = [0, .5, 1].flatMap((k) => {
    const j = joints(name, k);
    return POSES[name].front ? [j.head, ...mirror(j).flatMap((s) => Object.values(s))] : Object.values(j);
  });
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y), room = 30;
  return [Math.min(...xs) - room, Math.min(...ys) - room, Math.max(...xs) + room, Math.max(...ys) + room];
}

export function drawDemo(canvas, name, k) {
  const pen = canvas.getContext('2d'), { width, height } = canvas, pose = POSES[name], j = joints(name, k);
  const [x0, y0, x1, y1] = box(name), scale = Math.min(width / (x1 - x0), height / (y1 - y0));
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, width, height);
  pen.setTransform(
    scale,
    0,
    0,
    scale,
    (width - (x1 + x0) * scale) / 2,
    (height - (y1 + y0) * scale) / 2,
  );
  pen.lineCap = pen.lineJoin = 'round';
  const line = (points, colour, thick) => {
    pen.strokeStyle = colour;
    pen.lineWidth = thick;
    pen.beginPath();
    points.forEach((p, i) => i ? pen.lineTo(p.x, p.y) : pen.moveTo(p.x, p.y));
    pen.stroke();
  };
  const dot = (p, size, colour) => {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(p.x, p.y, size, 0, 7);
    pen.fill();
  };
  const BODY = '#fff6f3', FAR = '#7d7073';
  let hands = [j.wr];
  if (pose.front) {
    const pair = mirror(j);
    pair.forEach((s) => {
      line([s.hip, s.kn, s.an], BODY, 15);
      line([s.sh, s.el, s.wr], HOT, 12);
    });
    line([pair[0].sh, pair[1].sh, pair[1].hip, pair[0].hip, pair[0].sh], BODY, 15);
    hands = pair.map((s) => s.wr);
  } else {
    if (j.kn2) line([j.hip, j.kn2, j.an2], FAR, 14);
    line([j.hip, j.kn, j.an, j.toe], BODY, 16);
    line([j.sh, j.hip], BODY, 22);
    line([j.sh, j.el, j.wr], HOT, 13);
  }
  dot(j.head, 19, BODY);
  if (pose.prop === 'plate') line([step(j.an, 34, 325), step(j.an, 34, 145)], FAR, 9);
  else if (pose.prop) hands.forEach((h) => dot(h, pose.prop === 'bar' ? 15 : 11, FAR));
  pen.setTransform(1, 0, 0, 1, 0, 0);
}

// Plays the demo until the returned function is called. People who asked for less motion get one still picture.
export function playDemo(canvas, name) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
    drawDemo(canvas, name, 1);
    return () => {};
  }
  let on = true;
  const start = performance.now();
  const draw = (now) => {
    if (!on) return;
    drawDemo(canvas, name, (1 - Math.cos(Math.max(0, now - start) / 1400 * Math.PI)) / 2);
    requestAnimationFrame(draw);
  };
  draw(start);
  return () => on = false;
}
