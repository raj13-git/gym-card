// Sums about workouts. Nothing here touches the screen or the storage.
import { EX, MUS } from './exercises.js';
import { k1, num, pad } from './helpers.js';

// ===== One exercise =====
export const mus = (e) => (e.m || EX[e.n] || '').split(' ').filter((m) => m && m !== 't');
export const timed = (e) => /\bt\b/.test(e.m || EX[e.n] || '');
export const done = (e) => e.sets.map((s) => ({ kg: num(s.kg), r: num(s.r) })).filter((s) => s.r);
const setMax = (s) => s.kg ? (s.r === 1 ? s.kg : s.kg * (1 + s.r / 30)) : 0;
export const orm = (e) => timed(e) ? 0 : Math.max(0, ...done(e).map(setMax));
const lifted = (e) => timed(e) ? 0 : done(e).reduce((sum, s) => sum + s.kg * s.r, 0);

export function line(e) {
  const g = [];
  done(e).forEach((s) => {
    const l = g[g.length - 1];
    l && l.kg === s.kg ? l.r.push(s.r) : g.push({ kg: s.kg, r: [s.r] });
  });
  const u = timed(e) ? ' s' : '';
  return g.map((x) => (x.kg ? k1(x.kg) + ' kg × ' : u ? '' : 'Bodyweight × ') + x.r.join(', ') + u)
    .join('   ');
}

// Lighter sets to do first, from the weight of the first real set.
export function warmUp(e, kg) {
  if (timed(e) || kg < 30) return '';
  const barbell = /barbell|squat|bench|deadlift|overhead press|rdl|romanian/i.test(e.n) &&
    !/\bDB\b|smith|goblet|bulgarian|single/i.test(e.n);
  const step = /\bDB\b/.test(e.n) ? 2 : 2.5, out = barbell ? ['Empty bar × 10'] : [];
  let last = barbell ? 20 : 0;
  for (const [part, reps] of [[.5, 8], [.7, 5], [.85, 2]]) {
    const w = Math.round(kg * part / step) * step;
    if (w <= last || w >= kg) continue;
    out.push(k1(w) + ' kg × ' + reps);
    last = w;
  }
  return out.join(', ');
}

// Other exercises for the same main muscle, when a machine is taken.
export const swaps = (e, taken, missing = []) =>
  Object.keys(EX).filter((n) =>
    EX[n].split(' ')[0] === mus(e)[0] && !missing.includes(gearOf(n)) &&
    !taken.some((t) => t.toLowerCase() === n.toLowerCase())
  );

// What an exercise needs, or '' for body weight and names the app does not know.
export const GEAR = ['Barbell', 'Dumbbells', 'Cables', 'Machines', 'Smith machine'];
const NEEDS = [
  [/smith/i, 'Smith machine'],
  [/\bDB\b|goblet|hammer|arnold|lateral raise$|^single-leg rdl|overhead triceps/i, 'Dumbbells'],
  [
    /machine|leg press|leg curl|leg extension|pec fly|hack|(seated|standing) calf|back extension/i,
    'Machines',
  ],
  [/cable|pulldown|pushdown|face pull/i, 'Cables'],
  [
    /barbell|bench press|^(back |front )?squats?$|deadlift|rdl|overhead press|skull|hip thrust|preacher|flat press/i,
    'Barbell',
  ],
];
export const gearOf = (n) => n in EX ? NEEDS.find(([names]) => names.test(n))?.[1] ?? '' : '';

// An exercise is stuck when the last three times were no better than before that.
export function stuck(list, name) {
  const past = list.flatMap((w) => w.items.filter((e) => e.n === name && orm(e) > 0));
  if (past.length < 4) return null;
  const best = Math.max(...past.slice(3).map(orm));
  if (Math.max(...past.slice(0, 3).map(orm)) > best * 1.0005) return null;
  return {
    times: past.findLastIndex((e) => orm(e) >= best * .9995),
    kg: Math.max(...done(past[0]).map((s) => s.kg)),
  };
}

// ===== One workout =====
export const vol = (w) => w.items.reduce((sum, e) => sum + lifted(e), 0);
export const sets = (w) => w.items.reduce((sum, e) => sum + done(e).length, 0);

// ===== Many workouts =====
export const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseDay = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export function monday(day) {
  const d = parseDay(day);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d;
}

// Weeks in a row with a workout. A week that has only just started does not break the run.
export function weekStreak(list, now) {
  const weeks = new Set(list.map((w) => iso(monday(w.date)))), d = monday(now);
  if (!weeks.has(iso(d))) d.setDate(d.getDate() - 7);
  let n = 0;
  while (weeks.has(iso(d))) {
    n++;
    d.setDate(d.getDate() - 7);
  }
  return n;
}

// One entry a day, Monday first, for the weeks up to this one.
export function calendar(list, now, weeks) {
  const count = {}, d = monday(now), out = [];
  list.forEach((w) => count[w.date] = (count[w.date] || 0) + sets(w));
  d.setDate(d.getDate() - 7 * (weeks - 1));
  for (let i = 0; i < weeks * 7; i++) {
    const date = iso(d);
    out.push({ date, sets: count[date] || 0, future: date > now });
    d.setDate(d.getDate() + 1);
  }
  return out;
}

// Sets for each main muscle from Monday up to today.
export function weekSets(list, now) {
  const week = iso(monday(now)), out = {};
  list.filter((w) => w.date >= week && w.date <= now).forEach((w) =>
    w.items.forEach((e) => {
      const m = mus(e)[0], n = done(e).length;
      if (m && n) out[m] = (out[m] || 0) + n;
    })
  );
  return out;
}

// A session planned in the last three days that has not been done since. days: session names from Sunday.
export function missed(list, days, now) {
  for (const back of [3, 2, 1]) {
    const d = parseDay(now);
    d.setDate(d.getDate() - back);
    const date = iso(d), name = days[d.getDay()];
    if (!name || name === days[parseDay(now).getDay()]) continue;
    if (!list.some((w) => w.date < date)) continue; // the person had not started yet
    if (!list.some((w) => w.ses === name && w.date >= date)) return { name, date };
  }
  return null;
}

// What was done from one day to another. Protein is the average of the days with food,
// weight is the last weigh-in. Both are 0 when there is nothing to show.
export function weekSum({ workouts, food, weights }, from, to) {
  const inside = (x) => x.date >= from && x.date <= to;
  const trained = workouts.filter(inside), eaten = food.filter(inside);
  const last = weights.filter(inside).reduce((a, b) => a && a.date > b.date ? a : b, null);
  return {
    workouts: trained.length,
    sets: trained.reduce((sum, w) => sum + sets(w), 0),
    kg: trained.reduce((sum, w) => sum + vol(w), 0),
    protein: eaten.reduce((sum, f) => sum + num(f.p), 0) / (new Set(eaten.map((f) => f.date)).size || 1),
    weight: last?.kg ?? 0,
  };
}

// The last day each main muscle was trained.
export function lastTrained(list) {
  const last = {};
  list.forEach((w) =>
    w.items.forEach((e) => {
      const m = mus(e)[0];
      if (MUS.includes(m) && done(e).length && !(last[m] >= w.date)) last[m] = w.date;
    })
  );
  return last;
}

export function records(list, name) {
  let heavy = null, reps = null, total = null;
  [...list].reverse().forEach((w) =>
    w.items.filter((e) => e.n === name && !timed(e)).forEach((e) => {
      done(e).forEach((s) => {
        if (!heavy || s.kg > heavy.kg || s.kg === heavy.kg && s.r > heavy.r) heavy = { ...s, date: w.date };
        if (!reps || s.r > reps.r || s.r === reps.r && s.kg > reps.kg) reps = { ...s, date: w.date };
      });
      const kg = lifted(e);
      if (kg && (!total || kg > total.kg)) total = { kg, date: w.date };
    })
  );
  return { heavy, reps, total };
}

// Everything the month card shows. month is like 2026-12.
// A jump above 50% is left out: it nearly always means the first try was very light.
export function monthSum(list, month) {
  const inside = list.filter((w) => w.date.startsWith(month)),
    earlier = list.filter((w) => w.date < month),
    best = {},
    past = {},
    first = {},
    muscles = {};
  earlier.forEach((w) => w.items.forEach((e) => past['_' + e.n] = Math.max(past['_' + e.n] || 0, orm(e))));
  [...inside].reverse().forEach((w) =>
    w.items.forEach((e) => {
      const key = '_' + e.n, top = orm(e), m = mus(e)[0], n = done(e).length;
      if (m && n) muscles[m] = (muscles[m] || 0) + n;
      if (!top) return;
      first[key] ??= top;
      best[key] = Math.max(best[key] || 0, top);
    })
  );
  const gains = Object.keys(best).map((key) => {
    const from = past[key] || first[key];
    return { name: key.slice(1), from, to: best[key], up: (best[key] / from - 1) * 100 };
  }).filter((g) => g.up >= .05 && g.up <= 50).sort((a, b) => b.up - a.up);
  return {
    workouts: inside.length,
    days: new Set(inside.map((w) => w.date)).size,
    sets: inside.reduce((sum, w) => sum + sets(w), 0),
    kg: inside.reduce((sum, w) => sum + vol(w), 0),
    muscles: Object.entries(muscles).sort((a, b) => b[1] - a[1]),
    gains,
  };
}

export const FELT = ['', 'Easy', 'Good', 'Very hard'];
// A table for Excel or Google Sheets, one row a set.
export function csv(list) {
  const cell = (v) => {
    if (typeof v === 'number') return String(v);
    // a spreadsheet may split at any of these marks, and would run a piece starting with = + - @ as a formula
    const t = String(v).replace(/[\t\r\n;|]+/g, ' ').replace(/(^|,)(\s*)(?=[=+\-@])/g, "$1$2'");
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const rows = [['Date', 'Workout', 'Minutes', 'Exercise', 'Set', 'Weight kg', 'Reps', 'Seconds', 'Felt']];
  [...list].reverse().forEach((w) =>
    w.items.forEach((e) =>
      done(e).forEach((s, i) =>
        rows.push([
          w.date,
          w.ses,
          w.mins || '',
          e.n,
          i + 1,
          s.kg || '',
          timed(e) ? '' : s.r,
          timed(e) ? s.r : '',
          FELT[e.f] || '',
        ])
      )
    )
  );
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
