// Raj Mode. Everything runs and is kept on this device.
import { EX, MUS, STARTERS } from './exercises.js';
import { openLive, resetForm, showForm } from './form-check.js';
import { guideFor } from './guides.js';
import {
  $,
  count,
  esc,
  fmt,
  font,
  give,
  GREY,
  HOT,
  k1,
  newCanvas,
  nice,
  num,
  pad,
  saidAt,
  say,
  store,
  text,
  today,
  whole,
} from './helpers.js';
import { closePhoto, PARTS, partsText, startFoodPhoto } from './food-photo.js';
import { drawLibrary, openExercise, startLibrary } from './library.js';
import { NEWS } from './news.js';
import { startSync, syncOn, syncSoon, syncTrouble } from './sync.js';
import {
  calendar,
  csv,
  done,
  FELT,
  GEAR,
  gearOf,
  iso,
  lastTrained,
  line,
  missed,
  monday,
  monthSum,
  mus,
  orm,
  parseDay,
  records,
  sets,
  stuck,
  swaps,
  timed,
  vol,
  warmUp,
  weekSets,
  weekStreak,
  weekSum,
} from './workouts.js';

// ===== Plans =====
// session names come from people and files, so this map must not inherit built-in keys
const tidy = (p) => {
  const s = Object.assign(Object.create(null), p.s);
  return {
    s,
    d: [0, 1, 2, 3, 4, 5, 6].map((i) => typeof p.d?.[i] === 'string' && p.d[i] in s ? p.d[i] : ''),
  };
};
const exercises = (text) =>
  text.split(',').map((part) => {
    const [name, sets] = part.split(':');
    return [name, +sets, EX[name]];
  });
const starter = (k) => {
  const [a, d] = STARTERS[k];
  return tidy({
    s: Object.fromEntries(
      Object.entries(a).map(([n, x]) => [n, exercises(x)]),
    ),
    d,
  });
};
let me = store.get('me', null), plans = store.get('plans', null);
const goodPlans = (p) =>
  !!p?.s && typeof p.s === 'object' && Array.isArray(p.d) &&
  Object.values(p.s).every((v) => Array.isArray(v) && v.every(Array.isArray));
if (!goodPlans(plans)) plans = starter('Push, pull, legs');
plans = tidy(plans);
const savePlans = () => store.set('plans', plans);
const clean = (o) => {
  const n = Object.create(null);
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    Object.entries(o).slice(0, 300).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim() && k !== '__proto__') n[k.slice(0, 60)] = v.trim().slice(0, 120);
    });
  }
  return n;
};
const notes = clean(store.get('notes', null));
// rest in seconds for exercises that do not use the usual rest
const RESTS = [60, 90, 120, 180, 240, 300];
const cleanRests = (o) => {
  const n = Object.create(null);
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    Object.entries(o).slice(0, 300).forEach(([k, v]) => {
      if (RESTS.includes(v) && k !== '__proto__') n[k.slice(0, 60)] = v;
    });
  }
  return n;
};
const rests = cleanRests(store.get('rests', null));
// what the person chose for themselves: weekly targets, rep ranges, and what their gym does not have
const RANGES = [[1, 3], [3, 5], [5, 8], [6, 8], [6, 10], [8, 10], [8, 12], [10, 12], [10, 15], [12, 15], [
  15,
  20,
]];
const STEPS = [.5, 1, 1.25, 2, 2.5, 5, 10];
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const cleanCoach = (o) => {
  const goals = {}, rules = Object.create(null);
  MUS.forEach((m) => {
    const n = o?.goals?.[m];
    if (Number.isInteger(n) && n > 0 && n <= 30) goals[m] = n;
  });
  if (o?.rules && typeof o.rules === 'object') {
    Object.entries(o.rules).slice(0, 300).forEach(([name, x]) => {
      const reps = RANGES.find(([lo, hi]) => lo === x?.reps?.[0] && hi === x.reps[1]),
        step = STEPS.includes(x?.step) ? x.step : 0;
      if ((reps || step) && name !== '__proto__') rules[whole(name.slice(0, 60))] = { reps, step };
    });
  }
  const some = (v, from) => Array.isArray(v) ? from.filter((x) => v.includes(x)) : [];
  return { goals, rules, noGear: some(o?.noGear, GEAR), noPlates: some(o?.noPlates, PLATES) };
};
const own = cleanCoach(store.get('coach', null));
const saveOwn = () => store.set('coach', own);
let list = [], cur = null, month = null, photo = null; // the Card screen shows a whole month when month is set
const SIZES = ['Waist', 'Chest', 'Shoulders', 'Arm', 'Thigh', 'Calf', 'Hips', 'Neck'];
// ===== Storage: everything stays in this browser =====
// The app was first called Gym card. The gc- keys and the gym-card mark in backup files must stay, or people lose their data.
const KEY = { workouts: 'id', food: 'id', weights: 'date', sizes: 'id' };
const load = (c) => {
  const raw = (() => {
    try {
      return localStorage.getItem('gc-' + c);
    } catch {
      return null;
    }
  })();
  if (!raw) return [];
  try {
    const a = JSON.parse(raw);
    if (!Array.isArray(a)) throw 0;
    return a.map(CLEAN[c]).filter(Boolean);
  } catch {
    try {
      localStorage.setItem('gc-damaged-' + c, raw);
      localStorage.removeItem('gc-' + c);
    } catch { /* nothing more can be done with the damaged copy */ }
    return [];
  }
};
// throws when the phone is out of space
const put = (c, a) => {
  localStorage.setItem('gc-' + c, JSON.stringify(a));
  syncSoon();
};
const db = {
  doc(p) {
    const [c, id] = p.split('/'), rest = () => load(c).filter((d) => d[KEY[c]] !== id);
    return {
      async set(v) {
        put(c, [...rest(), v]);
      },
      async delete() {
        put(c, rest());
      },
    };
  },
};
// removes one entry and offers to put it back in the same place
const takeOut = (c, id, draw) => {
  const all = load(c), at = all.findIndex((x) => x[KEY[c]] === id), without = all.filter((_, i) => i !== at);
  const save = (entries, failed) => {
    try {
      put(c, entries);
    } catch {
      say(failed);
      return false;
    }
    reload();
    draw();
    return true;
  };
  if (!save(without, 'Could not remove it. Try again.') || at < 0) return;
  say('Removed.', () => {
    const now = load(c);
    if (now.some((x) => x[KEY[c]] === id)) return;
    now.splice(at, 0, all[at]);
    save(now, 'Could not put it back. This phone may be out of storage.');
  });
};
const order = (a) => a.sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : (y.at || 0) - (x.at || 0));
const before = (w, n) =>
  list.filter((o) =>
    o.id !== w.id && (o.date < w.date || o.date === w.date && (o.at || 0) < (w.at || Infinity))
  ).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0)).map((o) =>
    o.items.find((e) => e.n === n)
  ).find((e) => e && done(e).length);
const bestBefore = (w, n) =>
  Math.max(
    0,
    ...list.filter((o) =>
      o.id !== w.id && (o.date < w.date || o.date === w.date && (o.at || 0) < (w.at || Infinity))
    ).flatMap((o) => o.items.filter((e) => e.n === n).map(orm)),
  );
const isBest = (w, e) => {
  const o = orm(e), b = bestBefore(w, e.n);
  return b > 0 && o > b * 1.0005;
};
const plan = (name) => ({
  ses: name,
  date: '',
  mins: '',
  items: (plans.s[name] || []).map(([n, c, m]) => ({
    n,
    m: m || EX[n] || '',
    sets: Array.from({ length: c }, () => ({ kg: '', r: '' })),
  })),
});
const fresh = () => plan(plans.d[new Date().getDay()] || 'Empty');
let draft = store.get('draft', null);
if (
  !Array.isArray(draft?.items) || !draft.items.every((e) => e?.n && Array.isArray(e.sets)) ||
  !sets(draft) && !draft.id && !draft.start
) draft = fresh();
const keep = () => {
  store.set('draft', draft);
  $('vol').textContent = fmt(vol(draft));
  $('cnt').textContent = sets(draft);
};

// ===== Log screen =====
// next set: rep range per exercise, then add weight once the top of the range is reached
const usualRange = (n) =>
  /calf|face pull/i.test(n)
    ? [12, 15]
    : /lateral|rear delt|reverse|front .*raise|leg extension/i.test(n)
    ? [10, 15]
    : /fly/i.test(n)
    ? [10, 12]
    : /^squat|smith squat|back squat|bench press|RDL|romanian/i.test(n)
    ? [6, 10]
    : /deadlift/i.test(n)
    ? [5, 8]
    : /incline|shoulder press|barbell row|overhead press|flat/i.test(n)
    ? [8, 10]
    : [8, 12];
const range = (n) => own.rules[n]?.reps ?? usualRange(n);
const stepOf = (e) => own.rules[e.n]?.step || usualStep(e);
const usualStep = (e) =>
  /\bDB\b|goblet|bulgarian|^RDL$/i.test(e.n)
    ? 2
    : /curl/i.test(e.n)
    ? 2.5
    : /quads|hamstrings|glutes|calves/.test(mus(e)[0] || '')
    ? 5
    : 2.5;
function nextSet(e, p) {
  const j = e.sets.findIndex((s) => !num(s.r));
  if (j < 0 || timed(e)) return null;
  const [lo, hi] = range(e.n), st = stepOf(e), ps = p ? done(p) : [], now = done(e), c = now[now.length - 1];
  const up = (kg) =>
    kg < 12 && !own.rules[e.n]?.step
      ? { kg, r: lo, text: 'one weight step above ' + k1(kg) + ' kg × ' + lo }
      : { kg: kg + st, r: lo };
  let t = null;
  if (ps.length) {
    const top = Math.max(...ps.map((s) => s.kg)),
      // an easy day earns more weight sooner, a very hard one means the same again
      hit = p.f !== 3 && ps.filter((s) => s.kg === top).every((s) => s.r >= (p.f === 1 ? lo : hi)),
      q = ps[Math.min(j, ps.length - 1)];
    t = !q.kg
      ? { kg: 0, r: q.r + 1 }
      : hit
      ? up(q.kg)
      : { kg: q.kg, r: p.f === 3 ? q.r : Math.max(q.r, Math.min(hi, q.r + 1)) };
  }
  if (c && c.kg) {
    if (c.r >= hi && (!t || c.kg >= t.kg)) t = up(c.kg);
    else if (c.r < lo) {
      if (!t || c.kg <= t.kg) {
        t = c.kg < 12 ? { kg: c.kg, r: lo } : { kg: c.kg - st, r: lo };
      }
    } else if (!t || c.kg > t.kg) t = { kg: c.kg, r: c.r };
  }
  return t && { ...t, j, text: t.text || (t.kg ? k1(t.kg) + ' kg × ' : 'Bodyweight × ') + t.r };
}
const prevOf = (e) => before({ ...draft, date: draft.date || today() }, e.n);
const hint = (i) => {
  const e = draft.items[i], b = $('sg' + i);
  if (!b) return; // this exercise is folded
  const t = nextSet(e, prevOf(e));
  b.hidden = !t;
  if (t) {
    b.textContent = 'Set ' + (t.j + 1) + ', try ' + t.text +
      (t.kg && !/above/.test(t.text) ? '. Tap to use' : '');
  }
};
const asPlan = () => draft.items.map((e) => [e.n, Math.max(1, e.sets.length), e.m || '']);
// the tools for one exercise, folded away until needed
let openMore = '';
const firstKg = (e) => {
  const p = prevOf(e);
  return num(e.sets[0]?.kg) || nextSet(e, p)?.kg || (p ? done(p)[0].kg : 0);
};
function more(e, i) {
  const warm = warmUp(e, firstKg(e)),
    others = swaps(e, draft.items.map((x) => x.n), own.noGear),
    rule = own.rules[e.n] ?? {},
    [lo, hi] = usualRange(e.n),
    form = guideFor(e.n)?.form,
    n = draft.items.length;
  const restName = (s) => Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '');
  return `<details class="more" data-n="${esc(e.n)}"${
    openMore === e.n ? ' open' : ''
  }><summary>More</summary>${
    warm ? `<p>Warm up first: ${warm}</p>` : ''
  }<label>Note<input class="memo" data-n="${i}" maxlength="120" placeholder="e.g. seat on 4" value="${
    esc(notes[e.n] || '')
  }"></label><div class="row"><label>Swap for<select data-w="${i}"><option value="">No change</option>${
    others.map((x) => `<option>${esc(x)}</option>`).join('')
  }</select></label><label>Rest after a set<select data-t="${i}"><option value="0">Usual</option>${
    RESTS.map((x) => `<option value="${x}"${rests[e.n] === x ? ' selected' : ''}>${restName(x)}</option>`)
      .join('')
  }</select></label></div>${
    timed(e)
      ? ''
      : `<div class="row"><label>Reps to aim for<select data-g="${i}"><option value="">Usual, ${lo} to ${hi}</option>${
        RANGES.map((x) =>
          `<option value="${x}"${String(rule.reps) === String(x) ? ' selected' : ''}>${x[0]} to ${
            x[1]
          }</option>`
        ).join('')
      }</select></label><label>Add weight in steps of<select data-p="${i}"><option value="0">Usual, ${
        usualStep(e)
      } kg</option>${
        STEPS.map((x) => `<option value="${x}"${rule.step === x ? ' selected' : ''}>${x} kg</option>`).join(
          '',
        )
      }</select></label></div>`
  }${EX[e.n] ? `<button class="x" data-a="hw" data-i="${i}">How to do it</button>` : ''}${
    form ? `<button class="x" data-a="fm" data-i="${i}">Check form live</button>` : ''
  }${i ? `<button class="x" data-a="up" data-i="${i}">Move up</button>` : ''}${
    i < n - 1 ? `<button class="x" data-a="dn" data-i="${i}">Move down</button>` : ''
  }<button class="x" data-a="rx" data-i="${i}">Remove</button></details>`;
}
// a lift that has not moved for a while: say so, with a lighter weight to try
const stuckText = (e) => {
  const s = draft.id ? null : stuck(list, e.n);
  if (!s) return '';
  const st = stepOf(e), light = Math.round(s.kg * .9 / st) * st;
  return `<p>No new best in ${s.times} workouts. ${
    light > 0 && light < s.kg ? 'Try a lighter day at about ' + k1(light) + ' kg, or' : 'You could'
  } change the reps or swap it in More.</p>`;
};
const feel = (e, i) =>
  done(e).length
    ? `<div class="feel"><span>It felt</span>${
      FELT.slice(1).map((word, k) =>
        `<button data-a="fe" data-i="${i}" data-j="${k + 1}" aria-pressed="${e.f === k + 1}">${word}</button>`
      ).join('')
    }</div>`
    : '';
// the exercise to offer for a muscle: the one done last, or else the first one the gym can do
const pickFor = (m) => {
  const fits = (n) => !own.noGear.includes(gearOf(n)) && !draft.items.some((e) => e.n === n);
  return list.flatMap((w) => w.items).find((e) => mus(e)[0] === m && fits(e.n))?.n ||
    Object.keys(EX).find((n) => EX[n].split(' ')[0] === m && fits(n));
};
function drawTips() {
  if (draft.id) return $('tips').innerHTML = '';
  const miss = sets(draft) ? null : missed(list, plans.d, today()), week = weekSets(list, today()), left = {};
  // sets already waiting in this workout count, so the tip does not ask for them again
  draft.items.forEach((e) => week[mus(e)[0]] = (week[mus(e)[0]] || 0) + e.sets.length);
  MUS.forEach((m) => own.goals[m] > (week[m] || 0) && (left[m] = own.goals[m] - (week[m] || 0)));
  const short = Object.keys(left).sort((a, b) => left[b] - left[a]), add = short.length && pickFor(short[0]);
  $('tips').innerHTML =
    (miss && miss.name !== draft.ses
      ? `<button data-do="${esc(miss.name)}">Do ${esc(miss.name)} now, planned for ${
        nice(miss.date)
      }</button>`
      : '') +
    (short.length
      ? `<p>After this workout, still short this week: ${
        short.slice(0, 4).map((m) => m + ' ' + count(left[m], 'set')).join(', ')
      }.</p>${add ? `<button data-add="${esc(add)}">Add ${esc(add)}</button>` : ''}`
      : '');
}
const addExercise = (n, m) => {
  if (draft.items.some((e) => e.n.toLowerCase() === n.toLowerCase())) {
    say(n + ' is already in this workout.');
    return false;
  }
  openItem = { n, m, sets: [1, 2, 3].map(() => ({ kg: '', r: '' })) };
  draft.items.push(openItem);
  drawLog();
  return true;
};
$('tips').onclick = (e) => {
  const d = e.target.dataset;
  if (d.do) {
    draft = { ...plan(d.do), date: draft.date, mins: draft.mins, start: draft.start };
    drawLog();
  }
  if (
    d.add &&
    addExercise(d.add, EX[d.add] || mus(list.flatMap((w) => w.items).find((x) => x.n === d.add)).join(' '))
  ) {
    say(d.add + ' added at the bottom.');
  }
};
// one exercise is open at a time: the one tapped last, or else the first one without sets
let openItem = null;
const openNow = () => {
  if (openItem !== false && !draft.items.includes(openItem)) {
    openItem = draft.items.find((e) => !done(e).length) ?? null;
  }
  return openItem;
};
function drawLog() {
  $('ses').innerHTML = [...new Set([...Object.keys(plans.s), 'Empty', draft.ses])].map((n) =>
    `<option>${esc(n)}</option>`
  ).join('');
  $('ses').value = draft.ses;
  $('keepp').hidden = !plans.s[draft.ses] || !!draft.id || !draft.items.length ||
    JSON.stringify(asPlan()) === JSON.stringify(plans.s[draft.ses].map(([n, c, m]) => [n, c, m || '']));
  $('keepp').textContent = 'Keep these exercises for ' + draft.ses;
  if (!draft.items.length) $('fadding').open = true;
  $('date').value = draft.date || today();
  $('mins').value = draft.mins || '';
  $('timer').textContent = draft.start ? 'Stop timer' : 'Start timer';
  $('save').textContent = draft.id ? 'Save changes' : 'Save and make card';
  const shownItem = openNow();
  $('exs').innerHTML = draft.items.map((e, i) => {
    const p = before({ ...draft, date: draft.date || today() }, e.n), ps = p ? done(p) : [];
    const open = e === shownItem, sum = done(e).length, note = notes[e.n];
    const head = `<button class="head" data-a="op" data-i="${i}" aria-expanded="${open}"><b>${
      esc(e.n)
    }</b><span>${sum ? count(sum, 'set') + ' done' : count(e.sets.length, 'set')}</span></button>`;
    if (!open) return `<div class="ex shut">${head}</div>`;
    return `<div class="ex">${head}${
      p ? `<p>Last time ${esc(line(p))}${p.f ? '. It felt ' + FELT[p.f].toLowerCase() : ''}</p>` : ''
    }${note ? `<p>Note: ${esc(note)}</p>` : ''}${
      stuckText(e)
    }<button class="x sg" id="sg${i}" data-a="us" data-i="${i}" hidden></button>${
      e.sets.map((s, j) => {
        const q = ps[j] || ps[ps.length - 1];
        return `<div class="set"><span>${
          j + 1
        }</span><input id="k${i}_${j}" data-i="${i}" data-j="${j}" data-f="kg" inputmode="decimal" aria-label="${
          esc(e.n)
        } set ${j + 1} kg" placeholder="${q && q.kg ? k1(q.kg) + ' kg' : 'kg'}" value="${
          esc(s.kg || '')
        }"><input id="r${i}_${j}" data-i="${i}" data-j="${j}" data-f="r" inputmode="numeric" aria-label="${
          esc(e.n)
        } set ${j + 1} ${timed(e) ? 'seconds' : 'reps'}" placeholder="${q ? q.r + ' ' : ''}${
          timed(e) ? 'sec' : 'reps'
        }" value="${
          esc(s.r || '')
        }"><button class="tick" data-a="ok" data-i="${i}" data-j="${j}" aria-pressed="${!!s
          .ok}" aria-label="${esc(e.n)} set ${j + 1} done">✓</button></div>`;
      }).join('')
    }<button class="x" data-a="as" data-i="${i}">+ Add set</button>${
      e.sets.length > 1 ? `<button class="x" data-a="rs" data-i="${i}">Remove last set</button>` : ''
    }${feel(e, i)}${more(e, i)}</div>`;
  }).join('') ||
    '<p>' +
      (me && draft.ses === 'Empty' && !plans.d[new Date().getDay()] ? 'No session is planned today. ' : '') +
      'Pick a session above, or add an exercise.</p>';
  draft.items.forEach((_, i) => hint(i));
  drawTips();
  keep();
}
$('keepp').onclick = () => {
  plans.s[draft.ses] = asPlan();
  savePlans();
  drawLog();
  say(draft.ses + ' will open like this from now on.');
};
$('newm').innerHTML = MUS.map((m) => `<option>${m}</option>`).join('');
$('names').innerHTML = Object.keys(EX).map((n) => `<option value="${n}">`).join('');
$('exs').addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d.n) {
    const n = draft.items[d.n].n, t = e.target.value.trim();
    if (t) notes[n] = t;
    else delete notes[n];
    store.set('notes', notes);
    return;
  }
  if (d.f) {
    draft.items[d.i].sets[d.j][d.f] = e.target.value;
    draft.date = draft.date || today();
    hint(d.i);
    keep();
  }
});
$('exs').addEventListener('toggle', (e) => {
  if (!e.target.matches('.more')) return;
  if (e.target.open) openMore = e.target.dataset.n;
  else if (openMore === e.target.dataset.n) openMore = '';
}, true);
$('exs').addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.t) {
    const n = draft.items[d.t].n, s = +e.target.value;
    if (s) rests[n] = s;
    else delete rests[n];
    store.set('rests', rests);
  }
  if (d.g || d.p) {
    const n = draft.items[d.g ?? d.p].n, rule = { ...own.rules[n] };
    if (d.g) rule.reps = RANGES.find((x) => String(x) === e.target.value);
    else rule.step = +e.target.value;
    if (rule.reps || rule.step) own.rules[n] = rule;
    else delete own.rules[n];
    saveOwn();
    hint(d.g ?? d.p);
  }
  if (d.w && e.target.value) {
    const it = draft.items[d.w], n = e.target.value;
    if (done(it).length) {
      e.target.value = '';
      return say('You already logged sets of ' + it.n + '. Add the new exercise at the bottom instead.');
    }
    openItem = draft.items[d.w] = { n, m: EX[n], sets: it.sets.map(() => ({ kg: '', r: '' })) };
    openMore = '';
    drawLog();
    say('Swapped for ' + n + ', only in this workout.');
  }
});
$('exs').addEventListener('click', (e) => {
  const d = (e.target.closest('.head') ?? e.target).dataset;
  if (!d.a) return;
  const it = draft.items[d.i];
  if (d.a === 'op') {
    openItem = openItem === it ? false : it;
    drawLog();
    const top = $('exs').children[d.i].getBoundingClientRect().top;
    if (top < 0) scrollBy(0, top - 12);
    return;
  }
  if (d.a === 'hw') {
    openExercise(it.n, own.noGear);
    return location.hash = 'library';
  }
  if (d.a === 'fm') {
    location.hash = 'form';
    return openLive(guideFor(it.n).form);
  }
  if (d.a === 'fe') it.f = it.f === +d.j ? 0 : +d.j;
  if (d.a === 'us') {
    const t = nextSet(it, prevOf(it));
    if (t && t.kg) it.sets[t.j].kg = k1(t.kg);
    drawLog();
    $('r' + d.i + '_' + t.j).focus();
    return;
  }
  const sure = (typed, t) => {
    if (!typed || e.target.textContent === t) return true;
    const o = e.target.textContent;
    e.target.textContent = t;
    setTimeout(() => e.target.textContent = o, 3000);
    return false;
  };
  if (d.a === 'rx' && !sure(it.sets.some((x) => num(x.r) || num(x.kg)), 'Tap again to remove')) return;
  if (d.a === 'rs' && !sure(num(it.sets.at(-1).r), 'Tap again to remove')) return;
  if (d.a === 'ok') {
    const x = it.sets[d.j];
    if (x.ok) x.ok = false;
    else {
      const p = prevOf(it), ps = p ? done(p) : [], q = ps[d.j] || ps.at(-1);
      if (!num(x.r) && !q) return say('Type the reps first.');
      if (!String(x.kg ?? '').trim() && q?.kg) x.kg = k1(q.kg);
      if (!String(x.r ?? '').trim()) x.r = String(q?.r || '');
      x.ok = true;
      draft.date = draft.date || today();
      rest(it.n);
    }
  }
  if (d.a === 'up' || d.a === 'dn') {
    draft.items.splice(d.i, 1);
    draft.items.splice(+d.i + (d.a === 'up' ? -1 : 1), 0, it);
  }
  if (d.a === 'rx') draft.items.splice(d.i, 1);
  if (d.a === 'rs') it.sets.pop();
  if (d.a === 'as') it.sets.push({ kg: it.sets.at(-1)?.kg || '', r: '' });
  drawLog();
  if (d.a === 'up' || d.a === 'dn') {
    document.querySelector('.more[open]')?.closest('.ex').scrollIntoView({ block: 'center' });
  }
});
$('ses').onchange = () => {
  if (sets(draft)) {
    $('ses').value = draft.ses;
    say('You have sets typed in. Save or clear them first.');
    return;
  }
  draft = { ...plan($('ses').value), date: draft.date, mins: draft.mins, start: draft.start };
  $('fadding').open = false;
  drawLog();
};
$('date').onchange = () => {
  draft.date = $('date').value;
  drawLog();
};
$('mins').oninput = () => {
  draft.mins = $('mins').value;
  keep();
};
// an iPhone cannot vibrate from a web app, so the end of a rest can also beep
let sound = null;
const unlockSound = () => { // a phone only allows sound that starts from a tap
  if (!store.get('beep', false)) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // keeps your music playing
    sound ??= new AudioContext();
    if (sound.state !== 'running') sound.resume().catch(() => {});
  } catch { /* the message on screen still shows */ }
};
const beep = () => {
  if (!sound || !store.get('beep', false)) return;
  for (const at of [0, .25]) {
    const tone = sound.createOscillator(), volume = sound.createGain(), start = sound.currentTime + at;
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(.3, start);
    volume.gain.exponentialRampToValueAtTime(.001, start + .18);
    tone.connect(volume).connect(sound.destination);
    tone.start(start);
    tone.stop(start + .2);
  }
};
let restEnd = 0;
const rest = (name) => {
  const n = rests[name] || +store.get('rest', 90);
  unlockSound();
  if (!n) return;
  restEnd = Date.now() + n * 1000;
  buzzed = false;
  clock();
};
let buzzed = false, lock = null;
const awake = async () => {
  try {
    if (draft.start && !document.hidden) {
      if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen');
    } else if (lock) {
      await lock.release();
      lock = null;
    }
  } catch { /* keeping the screen on is optional */ }
};
function clock() {
  const left = Math.ceil((restEnd - Date.now()) / 1000), on = restEnd > 0 && left > -8;
  $('rest').hidden = !on;
  document.body.classList.toggle('resting', on);
  if (on) {
    $('restt').textContent = left > 0
      ? 'Rest ' + Math.floor(left / 60) + ':' + pad(left % 60)
      : 'Rest is over. Next set.';
    if (left <= 0 && !buzzed) {
      buzzed = true;
      try {
        navigator.vibrate?.([200, 100, 200]);
        beep();
      } catch { /* vibration is optional */ }
    }
  } else restEnd = 0;
  if (draft.start) {
    $('timer').textContent = 'Stop timer, ' + Math.floor((Date.now() - draft.start) / 6e4) + ' min';
  }
}
setInterval(clock, 500);
$('rests').onclick = () => {
  restEnd = 0;
  clock();
};
$('restm').onclick = () => {
  restEnd = Math.max(restEnd, Date.now()) + 3e4;
  buzzed = false;
  clock();
};
const stop = () => {
  const m = Math.max(1, Math.round((Date.now() - draft.start) / 6e4));
  draft.mins = m > 300 ? '' : String(m);
  delete draft.start;
  if (m > 300) say('The timer ran for over 5 hours, so it was not used. Type the minutes.');
};
function loadUp() {
  const t = num($('ptot').value), b = +$('pbar').value;
  store.set('bar', b);
  if (!t) return $('pout').textContent = '';
  if (t > 700) return $('pout').textContent = 'Check the weight.';
  if (t < b) return $('pout').textContent = 'That is lighter than the bar.';
  let left = (t - b) / 2;
  const out = [];
  for (const x of PLATES.filter((x) => !own.noPlates.includes(x))) {
    const n = Math.floor(left / x + 1e-9);
    if (n) {
      out.push((n > 1 ? n + ' × ' : '') + x);
      left -= n * x;
    }
  }
  const short = Math.round(left * 200) / 100;
  $('pout').textContent = (out.length ? 'Each side: ' + out.join(', ') + ' kg.' : 'Just the bar.') +
    (short > .01 ? ' That makes ' + k1(t - short) + ' kg, the closest you can load.' : '');
}
$('pbar').value = String(store.get('bar', 20));
if (!$('pbar').value) $('pbar').value = '20';
$('ptot').oninput = $('pbar').onchange = loadUp;
$('timer').onclick = () => {
  draft.start ? stop() : draft.start = Date.now();
  drawLog();
  clock();
  awake();
};
$('clear').onclick = () => {
  if ($('clear').textContent !== 'Tap again to clear') {
    $('clear').textContent = 'Tap again to clear';
    setTimeout(() => $('clear').textContent = 'Clear this workout', 3000);
    return;
  }
  draft = fresh();
  drawLog();
  scrollTo(0, 0);
};
$('newx').onchange = () => {
  const m = EX[$('newx').value];
  if (m) $('newm').value = m.split(' ')[0];
};
$('addx').onclick = () => {
  const n = $('newx').value.trim();
  if (!n) return say('Type the exercise name first.');
  if (addExercise(n, EX[n] || $('newm').value)) $('newx').value = '';
};
$('save').onclick = async () => {
  if (!sets(draft)) return say('Enter reps for at least one set.');
  const wrong = (e, text) => {
    openItem = e;
    drawLog();
    say(text);
  };
  for (const e of draft.items) {
    for (const [j, x] of e.sets.entries()) {
      const kg = String(x.kg ?? '').trim(),
        rp = String(x.r ?? '').trim(),
        ok = (t) => /^\d+([.,]\d+)?$/.test(t),
        at = e.n + ', set ' + (j + 1) + ': ';
      if (kg && (!ok(kg) || num(kg) > 700)) return wrong(e, at + 'check the weight.');
      if (rp && (!ok(rp) || num(rp) > 1000)) {
        return wrong(e, at + 'check the ' + (timed(e) ? 'seconds.' : 'reps.'));
      }
      if (num(kg) && !num(rp) && rp !== '0') return wrong(e, at + 'add the reps, or remove the set.');
    }
  }
  if (draft.date > today()) return say('That date is in the future.');
  if (num(draft.mins) > 600) return say('Check the minutes.');
  if (draft.start) stop();
  const w = {
    id: draft.id || 'w' + Date.now(),
    ses: draft.ses === 'Empty' ? 'Workout' : draft.ses,
    date: draft.date || today(),
    mins: num(draft.mins),
    at: draft.at || Date.now(),
    items: draft.items.map((e) => ({ n: e.n, m: e.m || '', ...(e.f && { f: e.f }), sets: done(e) })).filter((
      e,
    ) => e.sets.length),
  };
  draft.id = w.id;
  draft.at = w.at;
  keep();
  cur = w;
  month = null;
  $('ttl').value = '';
  $('save').disabled = true;
  try {
    await db.doc('workouts/' + w.id).set(w);
    list = order([w, ...list.filter((o) => o.id !== w.id)]);
    draft = fresh();
    restEnd = 0;
    clock();
    awake();
    drawLog();
    due();
    const pb = w.items.filter((e) => isBest(w, e)).map((e) => e.n);
    say('Workout saved.' + (pb.length ? ' New best: ' + pb.slice(0, 3).join(', ') + '.' : ''));
  } catch {
    say('Could not save it. This phone may be out of storage. Your sets are still in Log.');
  }
  $('save').disabled = false;
  picks();
  location.hash = 'card';
};
// ===== Drawing =====
function rng(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function figure(c, cx, top, s, main, also, back) {
  const R = rng(7), lit = (m) => main.has(m) ? 2 : also.has(m) ? 1 : 0;
  const dot = (x, y, m, b) => {
    const l = lit(m);
    c.globalAlpha = Math.min(1, (l ? .62 : .24) + b * (l ? .38 : .4));
    c.fillStyle = l === 2 ? HOT : l === 1 ? '#ffc4b4' : '#e9e2e6';
    c.beginPath();
    c.arc(cx + x * s, top + y * s, (l ? .68 : .52) * s, 0, 7);
    c.fill();
  };
  const cap = (x1, y1, r1, x2, y2, r2, m, m2) => {
    const L = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / L, ny = (x2 - x1) / L, n = L * (r1 + r2) * .42;
    for (const f of [1, -1]) {
      for (let i = 0; i < n; i++) {
        const t = R(),
          q = Math.sin((R() - .5) * Math.PI),
          r = (r1 + (r2 - r1) * t) * q * (1 + .16 * Math.sin(t * Math.PI));
        dot(
          f * (x1 + (x2 - x1) * t + nx * r),
          y1 + (y2 - y1) * t + ny * r,
          m2 && r > 0 ? m2 : m,
          Math.abs(q) ** 3,
        );
      }
    }
  };
  const ell = (x, y, rx, ry, m) => {
    const n = rx * ry * 1.15;
    for (const f of x ? [1, -1] : [1]) {
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, q = Math.sin(R() * Math.PI / 2);
        dot(f * x + Math.cos(a) * q * rx, y + Math.sin(a) * q * ry, m, q ** 4);
      }
    }
  };
  ell(0, 25, 11, 15, '');
  cap(4, 38, 4, 7, 52, 6, back ? 'back' : '');
  ell(33, 62, 11, 11, 'shoulders');
  cap(41, 62, 9, 67, 60, 6.5, 'biceps', 'triceps');
  cap(68, 57, 7, 61, 28, 4.5, 'forearms');
  ell(60, 20, 5.5, 6.5, '');
  if (back) {
    ell(13, 64, 15, 13, 'back');
    cap(20, 78, 14, 11, 122, 8, 'back');
    ell(7, 132, 8, 8, 'back');
    ell(11, 150, 13, 11, 'glutes');
  } else {
    ell(14, 74, 14.5, 11.5, 'chest');
    cap(25, 82, 6, 18, 130, 5, 'abs');
    for (const y of [93, 105, 117, 129]) ell(6.5, y, 6, 5, 'abs');
    ell(11, 146, 12, 7, '');
  }
  cap(15, 162, 13, 19, 208, 8, back ? 'hamstrings' : 'quads');
  cap(20, 218, 9, 22, 258, 4.5, 'calves');
  ell(26, 267, 9, 4, '');
  for (let k = 1; k < 4; k++) {
    for (let a = 0; a < 6.28; a += .075) {
      c.globalAlpha = .34 - k * .08;
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(cx + Math.cos(a) * (28 + k * 17) * s, top + (270 + Math.sin(a) * (4 + k * 3)) * s, .45 * s, 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}
const fit = (c, t, f, w) => {
  c.font = f;
  if (c.measureText(t).width <= w) return t;
  while (t.length > 1 && c.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t.trim() + '…';
};
const wrap = (c, t, f, w) => {
  c.font = f;
  const o = [];
  let l = '';
  for (const x of t.split(' ')) {
    const n = l ? l + ' ' + x : x;
    if (l && c.measureText(n).width > w) {
      o.push(l);
      l = x;
    } else l = n;
  }
  o.push(l);
  return o;
};
const who = () => $('who').value.trim();
function groups(w) {
  const n = {}, a = new Set();
  w.items.forEach((e) => {
    const m = mus(e), c = done(e).length;
    if (!c || !m[0]) return;
    n[m[0]] = (n[m[0]] || 0) + c;
    m.slice(1).forEach((x) => a.add(x));
  });
  return { main: Object.keys(n).sort((x, y) => n[y] - n[x]), also: a };
}
function base(H) {
  const [v, c] = newCanvas(1080, H);
  c.fillStyle = '#000';
  c.beginPath();
  if (c.roundRect) c.roundRect(0, 0, 1080, H, 52);
  else c.rect(0, 0, 1080, H);
  c.fill();
  return [v, c];
}
function workoutCard(w, sample) {
  const g = groups(w), items = w.items.filter((e) => done(e).length), [, m] = newCanvas(9, 9);
  const name = $('ttl').value.trim() ||
      g.main.slice(0, 3).map((x) => x[0].toUpperCase() + x.slice(1)).join(' + ') ||
      'Workout',
    tl = wrap(m, name, font(88, 600), 920);
  const rows = items.map((e) => wrap(m, line(e), font(34, 400), 640).slice(0, 3)), y0 = 820 + tl.length * 96;
  const H = y0 + 60 + rows.reduce((a, r) => a + 72 + r.length * 42 + 18, 0) + 125, [v, c] = base(H);
  const cnt = (k) => items.reduce((a, e) => a + (k.includes(mus(e)[0]) ? done(e).length : 0), 0),
    back = cnt(['back', 'hamstrings', 'glutes']) > cnt(['chest', 'abs', 'quads']);
  figure(c, 325, 95, 2.35, new Set(g.main), g.also, back);
  text(c, nice(w.date), 1000, 120, font(36, 400), GREY, 'right');
  const v0 = vol(w),
    reps = items.reduce((a, e) => a + (timed(e) ? 0 : done(e).reduce((b, s) => b + s.r, 0)), 0);
  [
    [w.mins || '–', w.mins === 1 ? 'minute' : 'minutes'],
    [sets(w), sets(w) === 1 ? 'set' : 'sets'],
    v0 ? [fmt(v0), 'kg lifted'] : [fmt(reps), 'reps'],
  ].forEach(([a, b], i) => {
    text(c, String(a), 650, 270 + i * 180, font(104, 300));
    text(c, b, 654, 318 + i * 180, font(34, 400), GREY);
  });
  tl.forEach((t, i) => text(c, t, 80, 850 + i * 96, font(88, 600)));
  c.fillStyle = '#3a3033';
  c.fillRect(80, y0 - 10, 920, 2);
  let y = y0 + 58;
  items.forEach((e, i) => {
    const o = orm(e), p = before(w, e.n), po = p ? orm(p) : 0, up = o && po ? (o / po - 1) * 100 : 0;
    text(c, fit(c, e.n, font(42, 600), 650), 80, y, font(42, 600));
    const top = (x) => Math.max(0, ...done(x).map((q) => q.r)),
      mr = !o && p && !po ? top(e) - top(p) : 0,
      gain = up >= .05
        ? (isBest(w, e) ? 'PB  ' : '') + '+' + up.toFixed(1) + '%'
        : mr > 0
        ? '+' + mr + (timed(e) ? ' s' : mr === 1 ? ' rep' : ' reps')
        : '';
    if (gain) text(c, gain, 1000, y, font(42, 600), HOT, 'right');
    rows[i].forEach((r, j) => text(c, r, 80, y + 46 + j * 42, font(34, 400), GREY));
    if (o) text(c, '1RM ' + k1(o) + ' kg', 1000, y + 46, font(34, 400), GREY, 'right');
    y += 72 + rows[i].length * 42 + 18;
  });
  text(c, sample ? 'Sample numbers' : fit(c, who(), font(34, 500), 600), 80, H - 70, font(34, 500), GREY);
  text(c, 'RAJ MODE', 1000, H - 70, font(34, 700), HOT, 'right');
  return v;
}
const monthName = (m) => parseDay(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
function monthCard(m) {
  const s = monthSum(list, m), gains = s.gains.slice(0, 5), muscles = s.muscles.slice(0, 5);
  const H = 1240 + muscles.length * 62 + (gains.length ? 110 + gains.length * 96 : 0), [v, c] = base(H);
  const top = s.muscles.map(([x]) => x), n = Object.fromEntries(s.muscles), of = (x) => n[x] || 0;
  const back = of('back') + of('hamstrings') + of('glutes') > of('chest') + of('abs') + of('quads');
  figure(c, 325, 95, 2.35, new Set(top.slice(0, 5)), new Set(top.slice(5)), back);
  [[s.workouts, s.workouts === 1 ? 'workout' : 'workouts'], [s.sets, s.sets === 1 ? 'set' : 'sets'], [
    s.kg >= 1e5 ? k1(s.kg / 1000) : fmt(s.kg),
    s.kg >= 1e5 ? 'tonnes lifted' : 'kg lifted',
  ]].forEach(([a, b], i) => {
    text(c, String(a), 650, 270 + i * 180, font(104, 300));
    text(c, b, 654, 318 + i * 180, font(34, 400), GREY);
  });
  text(c, fit(c, $('ttl').value.trim() || monthName(m), font(88, 600), 920), 80, 880, font(88, 600));
  const heading = (t, y) => {
    c.fillStyle = '#3a3033';
    c.fillRect(80, y - 62, 920, 2);
    text(c, t, 80, y, font(34, 500), GREY);
  };
  let y = 1000;
  heading('Sets for each muscle', y);
  muscles.forEach(([name, sum]) => {
    y += 62;
    text(c, name[0].toUpperCase() + name.slice(1), 80, y, font(38, 500));
    c.fillStyle = HOT;
    c.fillRect(380, y - 24, 500 * sum / muscles[0][1], 20);
    text(c, String(sum), 1000, y, font(38, 500), '#fff', 'right');
  });
  if (gains.length) {
    y += 110;
    heading('Stronger this month', y);
    gains.forEach((g) => {
      y += 60;
      text(c, fit(c, g.name, font(42, 600), 650), 80, y, font(42, 600));
      text(c, '+' + g.up.toFixed(1) + '%', 1000, y, font(42, 600), HOT, 'right');
      text(c, '1RM from ' + k1(g.from) + ' to ' + k1(g.to) + ' kg', 80, y + 42, font(34, 400), GREY);
      y += 36;
    });
  }
  text(c, fit(c, who(), font(34, 500), 600), 80, H - 70, font(34, 500), GREY);
  text(c, 'RAJ MODE', 1000, H - 70, font(34, 700), HOT, 'right');
  return v;
}
function foodCard() {
  const s = ftot(),
    more = s.c + s.f > 0,
    low = more ? 108 : 0, // room for one more line
    [v, c] = base(1590 + low),
    left = s.tar - s.k,
    mx = Math.max(s.k, s.burn, s.tar, 1),
    tilt = Math.max(-.07, Math.min(.07, (s.burn - s.k) / mx * .16));
  text(c, nice(fday), 1000, 120, font(36, 400), GREY, 'right');
  text(c, who(), 80, 120, font(36, 600));
  c.save();
  c.translate(540, 700);
  c.rotate(tilt);
  for (let r = 0; r < 3; r++) {
    for (let x = -370; x <= 370; x += 13) {
      c.globalAlpha = .6;
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x, r * 9, 2.2, 0, 7);
      c.fill();
    }
  }
  [[-215, s.k, HOT], [215, s.burn, '#e9e2e6']].forEach(([x, n, col]) => {
    const h = n / mx * 470;
    c.fillStyle = col;
    for (let y = 0; y < h; y += 17) {
      for (let a = 0; a < 6.28; a += .27) {
        c.globalAlpha = .3 + .7 * Math.cos(a) ** 2;
        c.beginPath();
        c.arc(x + Math.cos(a) * 92, -14 - y + Math.sin(a) * 8, 2.9, 0, 7);
        c.fill();
      }
    }
  });
  c.restore();
  c.globalAlpha = 1;
  c.strokeStyle = '#fff';
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(540, 732);
  c.lineTo(578, 798);
  c.lineTo(502, 798);
  c.closePath();
  c.stroke();
  text(c, 'Eaten ' + fmt(s.k), 325, 850, font(36, 500), '#fff', 'center');
  text(
    c,
    (live() ? 'Burned so far ' : s.burn ? 'Burned about ' : 'Burned not set') + (s.burn ? fmt(s.burn) : ''),
    755,
    850,
    font(36, 400),
    GREY,
    'center',
  );
  text(
    c,
    !s.tar ? fmt(s.k) + ' kcal eaten' : left >= 0 ? fmt(left) + ' kcal to go' : fmt(-left) + ' kcal over',
    80,
    1040,
    font(88, 600),
  );
  [['Target', s.tar ? fmt(s.tar) + ' kcal' : 'Not set'], ['Eaten', fmt(s.k) + ' kcal'], [
    'Protein',
    fmt(s.p) + (s.pt ? ' of ' + fmt(s.pt) : '') + ' g',
  ], ...(more ? [['Carbs, fat, fibre', [s.c, s.f, s.b].map(fmt).join(', ') + ' g']] : [])].forEach(
    ([a, b], i) => {
      const y = 1175 + i * 108;
      c.fillStyle = '#3a3033';
      c.fillRect(80, y - 66, 920, 2);
      text(c, a, 80, y, font(42, 500));
      text(c, b, 1000, y, font(42, 400), '#c9bdbf', 'right');
    },
  );
  text(c, 'RAJ MODE', 1000, 1520 + low, font(34, 700), HOT, 'right');
  return v;
}
function compose(card) {
  if (!photo || opt.mode !== 'photo') return card;
  const [v, c] = newCanvas(1080, 1920), z = Math.max(1080 / photo.width, 1920 / photo.height);
  c.drawImage(
    photo,
    540 - photo.width * z / 2,
    960 - photo.height * z / 2,
    photo.width * z,
    photo.height * z,
  );
  const q = Math.min(opt.size / 100 * 1080 / card.width, 1800 / card.height),
    w = card.width * q,
    h = card.height * q;
  c.drawImage(card, 540 - w / 2, (1920 - h) * opt.pos / 100, w, h);
  return v;
}
const SAMPLE = () => ({
  id: 's',
  date: today(),
  mins: 72,
  items: [['Bench press', 60, [8, 8, 7, 7]], ['Overhead press', 35, [10, 9, 8]], ['Lateral raise', 10, [
    15,
    15,
    14,
  ]], ['Triceps pushdown', 25, [12, 12, 11]]].map(([n, kg, r]) => ({
    n,
    m: EX[n],
    sets: r.map((x) => ({ kg, r: x })),
  })),
});
// share sheet on phones, plain download elsewhere
const opt = { mode: 'card', size: 78, pos: 35 }, blobs = {};
let run = 0;
async function paint() {
  const id = ++run, tab = view();
  if (tab !== 'card' && !(tab === 'food' && $('fcard').open)) return;
  const w = cur || list[0],
    img = tab === 'card' ? 'shot' : 'fshot',
    whole = month && list.some((x) => x.date.startsWith(month)),
    v = compose(tab === 'food' ? foodCard() : whole ? monthCard(month) : workoutCard(w || SAMPLE(), !w));
  $('cnote').textContent = whole
    ? '1RM is an estimate. It compares your best this month with your best before it. Jumps above 50% are left out, as they usually follow a light first try.'
    : w
    ? '1RM is an estimate, and rough above about 12 reps. PB means your best so far.'
    : 'This is a sample. Save a workout and your own card appears here.';
  const b = await new Promise((r) => v.toBlob(r, 'image/png'));
  if (id !== run || !b) return;
  if (blobs[img]) URL.revokeObjectURL(blobs[img].u);
  blobs[img] = { b, u: URL.createObjectURL(b) };
  $(img).src = blobs[img].u;
}
$('fcard').ontoggle = () => paint();
let pt;
const soon = () => {
  clearTimeout(pt);
  pt = setTimeout(paint, 90);
};
document.querySelectorAll('.opts').forEach((o, i) => {
  o.innerHTML =
    `<button class="go" id="dl${i}">Share or save picture</button><details class="fold"><summary>Put it on your own photo</summary><div><label>Your photo<input type="file" accept="image/*" id="ph${i}"></label><div class="row" hidden><label>Card size<input type="range" min="45" max="96" value="78" id="sz${i}"></label><label>Up or down<input type="range" min="0" max="100" value="35" id="ps${i}"></label><button id="md${i}">Card without photo</button></div><p>Your photo stays on your phone until you share the picture yourself.</p></div></details>`;
  $('ph' + i).onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const im = new Image();
    im.src = URL.createObjectURL(f);
    try {
      await im.decode();
      photo = im;
      opt.mode = 'photo';
      syncOpt();
      paint();
    } catch {
      say('That photo could not be opened. Try a JPEG or a screenshot of it.');
    }
  };
  $('sz' + i).oninput = (e) => {
    opt.size = +e.target.value;
    syncOpt();
    soon();
  };
  $('ps' + i).oninput = (e) => {
    opt.pos = +e.target.value;
    syncOpt();
    soon();
  };
  $('md' + i).onclick = () => {
    opt.mode = opt.mode === 'photo' ? 'card' : 'photo';
    syncOpt();
    paint();
  };
  $('dl' + i).onclick = () => {
    const b = blobs[i ? 'fshot' : 'shot'];
    if (b) give(b.b, 'raj-mode-' + today() + '.png');
  };
});
function syncOpt() {
  for (const i of [0, 1]) {
    $('sz' + i).value = opt.size;
    $('ps' + i).value = opt.pos;
    $('md' + i).textContent = opt.mode === 'photo' ? 'Card without photo' : 'Card on photo';
    $('md' + i).parentNode.hidden = !photo;
  }
}
$('who').value = store.get('who', '');
$('who').oninput = () => {
  store.set('who', $('who').value);
  $('sname').value = $('who').value;
  soon();
};
$('ttl').oninput = soon;
let shown = 10, only = ''; // only: the session picked in History
function picks() {
  const a = cur && !list.some((w) => w.id === cur.id) ? [cur, ...list] : list;
  $('pick').innerHTML =
    a.map((w) => `<option value="${esc(w.id)}">${esc(nice(w.date))}, ${esc(w.ses)}</option>`).join('') ||
    '<option>None saved yet</option>';
  const months = [...new Set(list.map((w) => w.date.slice(0, 7)))];
  if (!months.includes(month)) month = null;
  $('pick').innerHTML += months.length
    ? '<optgroup label="Whole month">' +
      months.map((m) => `<option value="month:${m}">${monthName(m)}</option>`).join('') + '</optgroup>'
    : '';
  if (month) $('pick').value = 'month:' + month;
  else if (cur) $('pick').value = cur.id;
  const names = [...new Set(list.map((w) => w.ses))].sort((x, y) => x.localeCompare(y));
  if (!names.includes(only)) only = '';
  $('hfil').parentNode.hidden = names.length < 2;
  $('hfil').innerHTML = '<option value="">All sessions</option>' +
    names.map((n) => `<option${n === only ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const wanted = only ? list.filter((w) => w.ses === only) : list;
  $('hist').innerHTML =
    wanted.slice(0, shown).map((w) =>
      `<details class="fold ex"><summary>${esc(nice(w.date))}, ${esc(w.ses)}<span>${
        fmt(vol(w))
      } kg</span></summary><div><p>${
        w.items.map((e) => esc(e.n) + ' ' + esc(line(e))).join('<br>')
      }</p><button class="x" data-h="card" data-id="${
        esc(w.id)
      }">Card</button><button class="x" data-h="edit" data-id="${
        esc(w.id)
      }">Edit</button><button class="x" data-h="del" data-id="${esc(w.id)}">Delete</button></div></details>`
    ).join('') || '<p>No workouts yet. Your first one shows up here after you save it.</p>';
  if (wanted.length > shown) $('hist').innerHTML += '<button data-h="more">Show older workouts</button>';
  if (view() === 'history') drawProg();
}
$('pick').onchange = () => {
  const v = $('pick').value;
  month = v.startsWith('month:') ? v.slice(6) : null;
  if (!month) cur = list.find((w) => w.id === v) || cur;
  $('ttl').value = '';
  paint();
};
$('hfil').onchange = () => {
  only = $('hfil').value;
  shown = 10;
  picks();
};
$('hmonth').onclick = () => {
  month = today().slice(0, 7);
  if (!list.some((w) => w.date.startsWith(month))) month = list[0].date.slice(0, 7);
  $('ttl').value = '';
  picks();
  location.hash = 'card';
};
$('hist').onclick = async (e) => {
  const b = e.target;
  if (b.dataset.h === 'more') {
    shown += 20;
    return picks();
  }
  const w = list.find((x) => x.id === b.dataset.id);
  if (!w) return;
  if (b.dataset.h === 'card') {
    cur = w;
    month = null;
    $('ttl').value = '';
    picks();
    location.hash = 'card';
  }
  if (b.dataset.h === 'edit') {
    if (sets(draft) && draft.id !== w.id) {
      return say('You have an unsaved workout in Log. Save or clear it first.');
    }
    draft = JSON.parse(JSON.stringify(w));
    drawLog();
    location.hash = 'log';
  }
  if (b.dataset.h === 'del') {
    if (b.textContent !== 'Tap again to delete') {
      b.textContent = 'Tap again to delete';
      return;
    }
    try {
      await db.doc('workouts/' + w.id).delete();
      list = list.filter((x) => x.id !== w.id);
      if (cur?.id === w.id) cur = null;
      picks();
    } catch {
      say('Could not delete it. Try again.');
    }
  }
};
// ===== Food: one document per item =====
let items = [];
const aims = ((a) => ({ tar: num(a?.tar), pt: num(a?.pt), burn: num(a?.burn) }))(store.get('aims', null));
// watch numbers count for the day they were pasted; after that the plan's estimate is used again
let watch = store.get('watch', null);
const GRAMS = [['fp', 'p'], ['fcarb', 'c'], ['ffat', 'f'], ['ffib', 'b']]; // the boxes to type in
let fday = today();
const live = () => watch && watch.date === today() && fday === today() ? watch : null;
function readWatch(t) {
  t = t.toLowerCase().replace(/(\d)[,\s\u00a0\u202f](?=\d{3}(?!\d))/g, '$1');
  const g = (k) => {
    const m = t.match(new RegExp('(?:' + k + ')[^\\d\\n]*(\\d+(?:[.,]\\d+)?)\\s*(kj)?'));
    return m ? num(m[1]) / (m[2] ? 4.184 : 1) : 0;
  };
  const a = g('active'), b = g('resting|basal'), tot = g('total|burned');
  return {
    burn: Math.round(tot || (a && b ? a + b : 0)),
    half: !tot && !!a !== !!b,
    mins: Math.round(g('minutes|mins?\\b|exercise|workout')),
  };
}
document.querySelectorAll('.watch').forEach((o, i) => {
  o.innerHTML =
    `<label>Active and resting calories, minutes<textarea id="wt${i}" rows="3" placeholder="Active: 620&#10;Resting: 1700&#10;Minutes: 68"></textarea></label><div class="row"><button id="wp${i}">Paste</button><button id="wb${i}">Use watch numbers</button></div>`;
  $('wp' + i).hidden = !navigator.clipboard?.readText;
  $('wp' + i).onclick = async () => {
    try {
      $('wt' + i).value = (await navigator.clipboard.readText()).slice(0, 2000);
      $('wb' + i).click();
    } catch {
      say('Could not read what you copied. Hold your finger in the box and choose Paste.');
    }
  };
  $('wb' + i).onclick = () => {
    const w = readWatch($('wt' + i).value), out = [];
    if (w.burn > 9000 || w.mins > 600) {
      return say('Those numbers look too high. Check the text and try again.');
    }
    if (w.burn) {
      watch = { date: today(), burn: w.burn };
      store.set('watch', watch);
      out.push(fmt(w.burn) + ' kcal burned so far');
    }
    if (w.mins) {
      if (draft.date && draft.date !== today()) out.push('minutes skipped, as Log is on another date');
      else {
        draft.mins = String(w.mins);
        delete draft.start;
        $('mins').value = draft.mins;
        $('timer').textContent = 'Start timer';
        keep();
        out.push(w.mins + ' minutes put in Log');
      }
    }
    if (!out.length) {
      return say(
        w.half
          ? 'Calories need both Active and Resting.'
          : 'No numbers found. Use lines like Active: 620, Resting: 1700, Minutes: 68.',
      );
    }
    $('wt' + i).value = '';
    drawFood();
    say('Added: ' + out.join(', ') + '.' + (w.half ? ' Calories need both Active and Resting.' : ''));
  };
});
// what one food, or a whole day, holds
const parts = (f) => Object.fromEntries(PARTS.map((n) => [n, num(f[n])]));
const holds = (f) =>
  num(f.c) + num(f.f) ? partsText(parts(f)) : fmt(num(f.k)) + ' kcal, ' + fmt(num(f.p)) + ' g protein';
const ftot = () => {
  const t = items.filter((i) => i.date === fday);
  return {
    ...Object.fromEntries(PARTS.map((n) => [n, t.reduce((a, i) => a + num(i[n]), 0)])),
    ...aims,
    burn: live()?.burn || aims.burn,
  };
};
// calories and protein so far, against the targets
function drawBars() {
  const t = ftot();
  $('fbars').innerHTML = [['Calories', t.k, t.tar, ''], ['Protein', t.p, t.pt, ' g']].map((
    [name, n, goal, unit],
  ) =>
    `<div class="mb"><span>${name}</span><i><b style="width:${
      goal ? Math.min(100, n / goal * 100) : 0
    }%"></b></i><span>${fmt(n)}${goal ? ' of ' + fmt(goal) : ''}${unit}</span></div>`
  ).join('');
}
function drawFood() {
  drawBars();
  if (document.activeElement !== $('fburn')) $('fburn').value = live()?.burn || aims.burn || '';
  $('bnote').textContent = live()
    ? 'Burned is from your watch, so far today. It clears tomorrow.'
    : 'All three are optional. If your watch shows calories burned, paste them in Numbers from your watch.';
  $('fdate').value = fday;
  const seen = new Map();
  [...items].reverse().forEach((i) => {
    const k = (i.t || '').toLowerCase();
    if (k && !seen.has(k)) seen.set(k, i);
  });
  const often = [...seen.values()].filter((i) => !PORTION.test(i.t)).slice(0, 6);
  $('frec').innerHTML = often.map((i) => `<button data-id="${esc(i.id)}">${esc(i.t)}</button>`).join('');
  $('flist').innerHTML = items.filter((i) => i.date === fday).map((i) =>
    `<div class="ex top"><span>${esc(i.t || 'Food')}, ${
      holds(i)
    }</span><button class="x" data-do="edit" data-id="${esc(i.id)}">Edit</button><button class="x" data-id="${
      esc(i.id)
    }">Remove</button></div>`
  ).join('');
  const all = ftot();
  $('fsum').textContent = all.c + all.f + all.b
    ? 'Carbs ' + fmt(all.c) + ' g, fat ' + fmt(all.f) + ' g, fibre ' + fmt(all.b) + ' g.'
    : '';
  const from = parseDay(fday);
  from.setDate(from.getDate() - 6);
  const week = items.filter((i) => i.date >= iso(from) && i.date <= fday),
    days = new Set(week.map((i) => i.date)).size;
  const mean = (k) => fmt(week.reduce((a, i) => a + num(i[k]), 0) / days);
  $('favg').textContent = days > 1
    ? 'Average of the ' + days + ' days you logged in the last 7: ' + mean('k') + ' kcal, ' + mean('p') +
      ' g protein.'
    : '';
  const d = lastFood();
  $('fcopy').hidden = !d || items.some((i) => i.date === fday);
  if (d) $('fcopy').textContent = 'Same food as ' + nice(d);
  soon();
}
// a food that was logged as half or double says so at the end of its name
const PORTION = / × (½|2)$/, FOODS = ['fwhat', 'fk', ...GRAMS.map(([i]) => i)]; // the boxes of the food form
let editing = null, portion = null; // the entry being changed, and the usual food that was picked
function fillFood(f, times = 1) {
  const part = { 0.5: ' × ½', 2: ' × 2' }[times] ?? '', show = (n) => n ? k1(num(n) * times) : '';
  $('fwhat').value = str(f.t, 120 - part.length) + part;
  $('fk').value = show(f.k);
  GRAMS.forEach(([box, n]) => $(box).value = show(f[n]));
  if (GRAMS.slice(1).some(([box]) => $(box).value)) $('fmore').open = true;
  $('fpor').hidden = !portion;
  for (const b of $('fpor').children) b.setAttribute('aria-pressed', +b.dataset.times === times);
}
function clearFood() {
  editing = portion = null;
  FOODS.forEach((i) => $(i).value = '');
  $('fpor').hidden = $('fstay').hidden = true;
  $('fadd').textContent = 'Add food';
}
$('fstay').onclick = clearFood;
$('fpor').onclick = (e) => {
  if (portion && e.target.dataset.times) fillFood(portion, +e.target.dataset.times);
};
$('fwhat').oninput = () => {
  portion = null;
  $('fpor').hidden = true;
};
const lastFood = () => items.map((i) => i.date).filter((d) => d < fday).sort().at(-1);
$('fcopy').onclick = () => {
  const d = lastFood();
  if (!d) return;
  const copies = items.filter((i) => i.date === d).map((i, n) => ({
    ...i,
    id: 'f' + Date.now() + '_' + n,
    date: fday,
  }));
  try {
    put('food', [...load('food'), ...copies]);
    items = [...items, ...copies];
    drawFood();
    say('Copied. Remove what you did not eat.');
  } catch {
    say('Could not save that. This phone may be out of storage.');
  }
};
[['ftar', 'tar'], ['fpt', 'pt'], ['fburn', 'burn']].forEach(([i, k]) => {
  $(i).value = aims[k] || '';
  $(i).oninput = () => {
    const n = num($(i).value);
    if (k === 'burn' && live()) {
      watch.burn = n;
      store.set('watch', watch);
    } else {
      aims[k] = n;
      store.set('aims', aims);
    }
    drawBars();
    soon();
  };
});
$('fadd').onclick = () => {
  const k = num($('fk').value);
  if (!k) return say('Enter the calories.');
  const typed = Object.fromEntries(GRAMS.map(([i, n]) => [n, num($(i).value)]));
  if (k > 10000 || Object.values(typed).some((g) => g > 1000)) {
    return say('Those numbers look too high. Check them.');
  }
  const f = {
    id: editing?.id ?? 'f' + Date.now(),
    date: editing?.date ?? fday,
    t: $('fwhat').value.trim(),
    k,
    ...typed,
  };
  try {
    const all = load('food'), at = all.findIndex((i) => i.id === f.id);
    all.splice(at < 0 ? all.length : at, 1, f);
    put('food', all);
    items = all;
    if (editing) say('Changed.');
    clearFood();
    drawFood();
  } catch {
    say('Could not save that. This phone may be out of storage.');
  }
};
$('fdate').onchange = () => {
  const d = $('fdate').value;
  if (!d || d > today()) {
    $('fdate').value = fday;
    return say('Pick today or an earlier day.');
  }
  fday = d;
  if (editing) clearFood();
  drawFood();
};
$('frec').onclick = (e) => {
  const i = items.find((x) => x.id === e.target.dataset.id);
  if (!i) return;
  portion = i;
  fillFood(i);
  say('Filled in. Pick how much, then tap ' + $('fadd').textContent + '.');
};
$('flist').onclick = (e) => {
  const { id } = e.target.dataset, f = items.find((i) => i.id === id);
  if (!f) return;
  if (e.target.dataset.do === 'edit') {
    clearFood();
    editing = f;
    fillFood(f);
    $('fadd').textContent = 'Save changes';
    $('fstay').hidden = false;
    $('fwhat').scrollIntoView({ block: 'center' });
    return;
  }
  if (editing?.id === id) clearFood();
  takeOut('food', id, drawFood);
};
// ===== Body weight: one document per day =====
let kgs = [];
const trend = (x) => {
  const sl = Math.round(x * 10) / 10, g = me?.goal || 'keep';
  return g === 'gain'
    ? (sl < .5
      ? 'That is slow for building muscle. Eating a little more usually helps.'
      : sl > 2
      ? 'That is quick, so some of it is probably fat.'
      : 'That is a good pace for building muscle.')
    : g === 'lose'
    ? (sl > -.5
      ? 'Not much change so far.'
      : sl < -4
      ? 'That is fast. Losing more than about 1 kg a week costs muscle, so eat a bit more.'
      : 'That is a steady pace.')
    : Math.abs(sl) <= .5
    ? 'That is steady.'
    : 'Your weight is moving more than you planned.';
};
const dayNo = (s) => {
  const [y, m, d] = s.split('-');
  return Date.UTC(y, m - 1, d) / 864e5;
};
function chart(svg, a, goal = 0) { // a: one {date, v} per day, oldest first
  const n = a.length;
  svg.style.display = n > 1 ? 'block' : 'none';
  const W = svg.clientWidth;
  if (n < 2 || !W) return;
  const vs = a.map((p) => p.v),
    near = goal && Math.abs(goal - vs.at(-1)) <= 10, // a goal far away would flatten the line
    mn = Math.min(...vs, near ? goal : Infinity),
    mx = Math.max(...vs, near ? goal : -Infinity),
    gap = Math.max(.5, (mx - mn) * .12),
    x0 = dayNo(a[0].date),
    x1 = dayNo(a[n - 1].date),
    X = (p) => 52 + (dayNo(p.date) - x0) / (x1 - x0) * (W - 72),
    Y = (k) => 20 + (mx + gap - k) / (mx - mn + 2 * gap) * 160;
  svg.setAttribute('viewBox', '0 0 ' + W + ' 220');
  svg.innerHTML =
    (mn === mx ? [mn] : [mn, mx]).map((k) =>
      `<line x1="52" x2="${W - 12}" y1="${Y(k)}" y2="${Y(k)}" stroke="#40363a"/><text x="44" y="${
        Y(k) + 5
      }" fill="#b9aaa8" font-size="14" text-anchor="end">${k1(k)}</text>`
    ).join('') +
    (near
      ? `<line x1="52" x2="${W - 12}" y1="${Y(goal)}" y2="${
        Y(goal)
      }" stroke="#fff6f3" stroke-dasharray="5 6"/>`
      : '') +
    `<polyline fill="none" stroke="#ff6a55" stroke-width="3" stroke-linejoin="round" points="${
      a.map((p) => X(p) + ',' + Y(p.v)).join(' ')
    }"/>` + a.map((p) => `<circle cx="${X(p)}" cy="${Y(p.v)}" r="4.5" fill="#ff6a55"/>`).join('') +
    `<text x="52" y="212" fill="#b9aaa8" font-size="14">${esc(nice(a[0].date))}</text><text x="${
      W - 12
    }" y="212" fill="#b9aaa8" font-size="14" text-anchor="end">${esc(nice(a[n - 1].date))}</text>`;
}
const WEEKS = 26;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
function drawTotals() {
  $('totals').hidden = !list.length;
  $('hsum').textContent = '';
  if (!list.length) return;
  const now = today(), week = iso(monday(now)), run = weekStreak(list, now), ago = new Date();
  ago.setDate(ago.getDate() - 29);
  const since = (d) => list.filter((w) => w.date >= d && w.date <= now).length;
  $('hsum').textContent = count(since(week), 'workout') + ' this week, ' + since(iso(ago)) +
    ' in the last 30 days.' + (run > 1 ? ' ' + run + ' weeks in a row.' : '');
  const days = calendar(list, now, WEEKS);
  $('cal').innerHTML = days.map((d) =>
    `<i${d.future ? ' class="later"' : d.sets ? ` class="on" title="${esc(nice(d.date))}"` : ''}></i>`
  ).join('');
  $('cal').setAttribute(
    'aria-label',
    count(days.filter((d) => d.sets).length, 'training day') + ' in the last ' + WEEKS + ' weeks',
  );
  const all = list.reduce((a, w) => a + vol(w), 0), m = monthSum(list, now.slice(0, 7));
  $('htotal').textContent = 'This month: ' + count(m.workouts, 'workout') + ', ' + fmt(m.kg) +
    ' kg. Since you started: ' + count(list.length, 'workout') + ', ' + fmt(all) + ' kg.';
}
function drawWeek() {
  const now = today(), start = monday(now), end = monday(now);
  start.setDate(start.getDate() - 7);
  end.setDate(end.getDate() - 1);
  const all = { workouts: list, food: items, weights: kgs },
    a = weekSum(all, iso(monday(now)), now),
    b = weekSum(all, iso(start), iso(end));
  $('fweek').hidden = !list.length;
  $('week').innerHTML = '<tr><td></td><th scope="col">So far</th><th scope="col">Last week</th></tr>' + [
    ['Workouts', 'workouts', fmt],
    ['Sets', 'sets', fmt],
    ['Lifted', 'kg', (n) => fmt(n) + ' kg'],
    ['Protein a day', 'protein', (n) => fmt(n) + ' g'],
    ['Body weight', 'weight', (n) => k1(n) + ' kg'],
  ].map(([name, k, show]) => {
    const cell = (n) => n || k !== 'protein' && k !== 'weight' ? show(n) : 'Not logged';
    return `<tr><th scope="row">${name}</th><td>${cell(a[k])}</td><td>${cell(b[k])}</td></tr>`;
  }).join('');
}
$('goals').innerHTML = MUS.map((m) =>
  `<label>${cap(m)}<select data-m="${m}"><option value="0">No target</option>${
    [4, 6, 8, 10, 12, 14, 16, 18, 20].map((n) => `<option value="${n}">${n} sets</option>`).join('')
  }</select></label>`
).join('');
$('goals').onchange = (e) => {
  const { m } = e.target.dataset, n = +e.target.value;
  if (n) own.goals[m] = n;
  else delete own.goals[m];
  saveOwn();
  drawMuscles();
  drawTips();
};
function drawMuscles() {
  $('goalbox').hidden = !list.length;
  $('goals').querySelectorAll('select').forEach((x) => x.value = String(own.goals[x.dataset.m] || 0));
  const now = today(), last = lastTrained(list.filter((w) => w.date <= now)), ms = weekSets(list, now);
  const names = MUS.filter((m) => ms[m] || own.goals[m]).sort((x, y) => (ms[y] || 0) - (ms[x] || 0)),
    big = Math.max(1, ...names.map((m) => ms[m] || 0));
  const part = (m) => Math.min(100, (ms[m] || 0) / (own.goals[m] || big) * 100);
  const none = MUS.filter((m) => !ms[m]).map((m) =>
    m + (last[m] ? ' (' + count(dayNo(now) - dayNo(last[m]), 'day') + ' ago)' : '')
  );
  $('mw').innerHTML = !list.length
    ? ''
    : '<p>Sets this week</p>' + names.map((m) =>
      `<div class="mb"><span>${cap(m)}</span><i><b style="width:${part(m)}%"></b></i><span>${ms[m] || 0}${
        own.goals[m] ? ' of ' + own.goals[m] : ''
      }</span></div>`
    ).join('') +
      `<p>${
        none.length ? 'Nothing yet for ' + none.join(', ') + '. ' : ''
      }Counts the main muscle of each exercise.</p>`;
}
let tab = 'hw'; // the part of History on screen
$('htabs').onclick = (e) => {
  if (!e.target.dataset.tab) return;
  tab = e.target.dataset.tab;
  drawProg();
};
function drawProg() {
  if (!list.length) tab = 'hw';
  $('htabs').hidden = !list.length;
  for (const b of $('htabs').children) {
    b.setAttribute('aria-pressed', b.dataset.tab === tab);
    $(b.dataset.tab).hidden = b.dataset.tab !== tab;
  }
  drawTotals();
  drawWeek();
  drawMuscles();
  const c = {};
  list.forEach((w) =>
    w.items.forEach((e) => {
      if (orm(e)) c['_' + e.n] = (c['_' + e.n] || 0) + 1;
    })
  );
  const names = Object.keys(c).sort((x, y) => c[y] - c[x]).map((x) => x.slice(1)),
    was = $('pex').value,
    most = names[0];
  names.sort((x, y) => x.localeCompare(y));
  $('prog').hidden = !names.length;
  if (!names.length) return;
  $('pex').innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join('');
  $('pex').value = names.includes(was) ? was : most;
  const n = $('pex').value, by = new Map();
  [...list].reverse().forEach((w) =>
    w.items.forEach((e) => {
      const o = e.n === n ? orm(e) : 0;
      if (o) by.set(w.date, Math.max(o, by.get(w.date) || 0));
    })
  );
  const pts = [...by].map(([date, v]) => ({ date, v })).sort((x, y) => x.date < y.date ? -1 : 1),
    f = pts[0],
    l = pts.at(-1),
    top = pts.reduce((x, y) => y.v > x.v ? y : x);
  $('ptext').textContent = pts.length < 2
    ? 'Estimated 1RM ' + k1(l.v) + ' kg. The chart starts after your next session with it.'
    : 'Estimated 1RM went from ' + k1(f.v) + ' to ' + k1(l.v) + ' kg. Best ' + k1(top.v) + ' kg on ' +
      nice(top.date) + '.';
  chart($('pchart'), pts);
  const rec = records(list, n), kgReps = (x) => k1(x.kg) + ' kg × ' + x.r;
  $('prec').innerHTML = [
    ['Heaviest set', rec.heavy, kgReps],
    ['Most reps', rec.reps, (x) => x.kg ? kgReps(x) : x.r],
    ['Best workout', rec.total, (x) => fmt(x.kg) + ' kg'],
  ].filter(([, x]) => x).map(([t, x, show]) =>
    `<div class="top"><span>${t}</span><span><b>${show(x)}</b>, ${esc(nice(x.date))}</span></div>`
  ).join('');
}
$('pex').onchange = drawProg;
// when the goal weight comes, at the pace of the last 60 days
const reach = (kg, monthly) => {
  const left = (me?.gw || kg) - kg, months = left / monthly;
  if (Math.abs(left) < .5 || Math.abs(monthly) < .1 || months < 0 || months > 24) return '';
  const d = new Date();
  d.setDate(d.getDate() + Math.round(months * 30));
  return ' At this pace you reach your goal around ' + monthName(iso(d).slice(0, 7)) + '.';
};
// ===== Body measurements: one per place and day =====
let cms = [];
function drawSizes() {
  if (!$('cday').value) $('cday').value = today();
  $('clist').innerHTML = SIZES.map((of) => {
    const a = cms.filter((x) => x.of === of).sort((x, y) => x.date < y.date ? -1 : 1), f = a[0], l = a.at(-1);
    if (!l) return '';
    const by = Math.round((l.cm - f.cm) * 10) / 10;
    return `<div class="ex top"><span>${of} ${k1(l.cm)} cm, ${esc(nice(l.date))}${
      a.length > 1
        ? `<br>${by ? (by > 0 ? 'Up ' : 'Down ') + k1(Math.abs(by)) + ' cm' : 'Same as'} since ${
          esc(nice(f.date))
        }`
        : ''
    }</span><button class="x" data-id="${esc(l.id)}">Remove</button></div>`;
  }).join('');
}
$('cof').innerHTML = SIZES.map((x) => `<option>${x}</option>`).join('');
$('csave').onclick = async () => {
  const cm = num($('ccm').value), date = $('cday').value || today(), of = $('cof').value;
  if (cm < 10 || cm > 250) return say('Enter the size in cm, like 84.');
  if (date > today()) return say('That date is in the future.');
  const x = { id: date + ' ' + of, date, of, cm };
  try {
    await db.doc('sizes/' + x.id).set(x);
    cms = [...cms.filter((o) => o.id !== x.id), x];
    $('ccm').value = '';
    drawSizes();
    say(of + ' saved.');
  } catch {
    say('Could not save it. This phone may be out of storage.');
  }
};
$('clist').onclick = (e) => {
  if (e.target.dataset.id) takeOut('sizes', e.target.dataset.id, drawSizes);
};
function drawWeight() {
  drawSizes();
  const a = [...kgs].sort((x, y) => x.date < y.date ? -1 : 1), n = a.length, day = dayNo;
  if (!$('wday').value) $('wday').value = today();
  $('wnow').textContent = n ? k1(a[n - 1].kg) + ' kg' : 'No weigh-in yet';
  const b = a.filter((w) => day(w.date) >= day(a[n - 1].date) - 60),
    m = b.length,
    span = m ? day(b[m - 1].date) - day(b[0].date) : 0;
  let t = 'Weigh in the same morning each week. The trend shows after two weigh-ins at least 14 days apart.';
  if (span >= 14) {
    const X = b.map((w) => day(w.date)),
      mx = X.reduce((p, x) => p + x, 0) / m,
      my = b.reduce((p, w) => p + w.kg, 0) / m,
      sl = X.reduce((p, x, i) => p + (x - mx) * (b[i].kg - my), 0) / X.reduce((p, x) =>
        p + (x - mx) ** 2, 0) *
        30;
    t = (Math.abs(sl) < .05
      ? 'Flat'
      : (sl > 0 ? 'Up about ' : 'Down about ') + Math.abs(sl).toFixed(1) + ' kg a month') +
      '. ' +
      (span >= 28 ? trend(sl) + reach(a[n - 1].kg, sl) : 'Give it four weeks before changing your food.');
  }
  $('wtrend').textContent = (n ? 'Last weighed ' + nice(a[n - 1].date) + '. ' : '') + t +
    (me?.gw ? ' Goal ' + k1(me.gw) + ' kg.' : '');
  chart($('wchart'), a.map((w) => ({ date: w.date, v: w.kg })), me?.gw);
  $('fweigh').hidden = !n;
  $('wnum').textContent = n;
  $('wlist').innerHTML = a.reverse().slice(0, 30).map((w) =>
    `<div class="ex top"><span>${esc(nice(w.date))}, ${k1(w.kg)} kg</span><button class="x" data-id="${
      esc(w.date)
    }">Remove</button></div>`
  ).join('');
}
$('wsave').onclick = async () => {
  const kg = num($('wkg').value), date = $('wday').value || today();
  if (kg < 30 || kg > 250) return say('Enter your weight in kg, like 69.4.');
  if (date > today()) return say('That date is in the future.');
  try {
    const w = { date, kg };
    await db.doc('weights/' + date).set(w);
    kgs = [...kgs.filter((x) => x.date !== date), w];
    $('wkg').value = '';
    drawWeight();
    say('Weight saved.');
  } catch {
    say('Could not save it. This phone may be out of storage.');
  }
};
$('wlist').onclick = (e) => {
  if (e.target.dataset.id) takeOut('weights', e.target.dataset.id, drawWeight);
};
let wide = 0;
new ResizeObserver(() => {
  const w = innerWidth;
  if (w === wide) return;
  wide = w;
  if (view() === 'weight') drawWeight();
  if (view() === 'history') drawProg();
}).observe(document.body);
// ===== Version: add the newest at the top on every release =====
const VER = NEWS[0][0];
$('newl').innerHTML = NEWS.map(([v, d, l]) => `<p>Version ${v}, ${d}<br>${l.map(esc).join('<br>')}</p>`).join(
  '',
);
const phone = () => {
  const u = navigator.userAgent,
    m = u.match(/(?:CriOS|FxiOS|SamsungBrowser|Chrome|Firefox|Version)\/(\d+)/),
    b = /CriOS|Chrome/.test(u) && !/Samsung/.test(u)
      ? 'Chrome'
      : /SamsungBrowser/.test(u)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(u)
      ? 'Firefox'
      : /Safari/.test(u)
      ? 'Safari'
      : 'browser';
  return (/iPhone/.test(u)
    ? 'iPhone'
    : /iPad/.test(u)
    ? 'iPad'
    : /Android/.test(u)
    ? 'Android'
    : 'Computer') + ', ' + b + (m ? ' ' + m[1] : '') + (home ? ', home screen app' : ', browser tab');
};
$('fbs').onclick = async () => {
  const t = $('fbt').value.trim();
  if (!t) return say('Write a message first.');
  const text = 'Raj Mode feedback\n' + $('fbk').value + ': ' + t + '\n\nVersion ' + VER + ', ' + phone();
  if (navigator.share) {
    try {
      await navigator.share({ text });
      $('fbt').value = '';
      return say('Thank you.');
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    say('Copied. Paste it in a message to the person who shared Raj Mode with you.');
  } catch {
    $('fbt').value = text;
    $('fbt').select();
    say('Copy this text and send it in a message.');
  }
};
// ===== Settings, first use, backup =====
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
$('splan').innerHTML = Object.keys(STARTERS).map((k) => `<option>${k}</option>`).join('');
const about = () => {
  const [a, d, note] = STARTERS[$('splan').value], n = d.filter(Boolean).length;
  $('splanp').textContent = n
    ? n + ' days a week: ' + Object.keys(a).join(', ') + '. ' + note + ' You can change everything later.'
    : 'Add your own sessions after you start.';
};
$('splan').onchange = about;
$('scopy').innerHTML = '<option value="">Empty</option>' +
  Object.entries(STARTERS).filter(([, [a]]) => Object.keys(a).length).map(([k, [a]]) =>
    `<optgroup label="${k}">${
      Object.entries(a).map(([n, x]) => `<option value="${x}" data-n="${n}">${n}</option>`).join('')
    }</optgroup>`
  ).join('');
const inApp = /Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent),
  ios = /iPhone|iPad/.test(navigator.userAgent),
  home = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
let ask = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ask = e;
  $('instb').hidden = false;
});
$('instb').onclick = async () => {
  await ask?.prompt();
  $('instb').hidden = true;
};
const ticks = (all, not, unit = '') =>
  all.map((x) =>
    `<label class="check"><input type="checkbox" value="${x}"${
      not.includes(x) ? '' : ' checked'
    }>${x}${unit}</label>`
  ).join('');
const unticked = (box) => [...$(box).querySelectorAll('input:not(:checked)')].map((x) => x.value);
$('sgear').onchange = () => {
  own.noGear = unticked('sgear');
  $('fgyms').textContent = own.noGear.length ? own.noGear.length + ' left out' : 'Everything';
  saveOwn();
  drawLog();
};
$('splates').onchange = () => {
  own.noPlates = unticked('splates').map(Number);
  saveOwn();
  loadUp();
};
function drawSet() {
  $('sh').textContent = me ? 'Settings' : 'Set up Raj Mode';
  $('intro').hidden = !!me;
  $('sgo').hidden = !!me;
  $('sswap').hidden =
    $('week').hidden =
    $('bout').hidden =
    $('stable').hidden =
      !me;
  for (const part of ['fses', 'fgym', 'fai', 'fwipe', 'fnews', 'ffb']) $(part).hidden = !me;
  // setting up shows the first two parts as one plain form
  const setup = $('settings').classList;
  if (!me || setup.contains('setup')) $('fyou').open = $('fplan').open = !me;
  setup.toggle('setup', !me);
  if (me) {
    store.set('ver', VER);
    $('upd').hidden = true;
  }
  $('sback').hidden = !me || !goodPlans(store.get('plans-old', null));
  about();
  $('inst').hidden = home || !(inApp || ios);
  $('inst').textContent = inApp
    ? 'You are inside another app. Open this page in ' + (ios ? 'Safari' : 'Chrome') +
      ' first, or what you save here can get lost.'
    : 'Before you start: in Safari tap Share, then Add to Home Screen, and open Raj Mode from there. What you type in Safari does not move to the home screen app.';
  $('sname').value = $('who').value;
  $('sgoal').value = me?.goal || 'gain';
  $('srest').value = String(store.get('rest', 90));
  $('sbeep').value = store.get('beep', false) ? '1' : '0';
  if (document.activeElement !== $('sgw')) $('sgw').value = me?.gw || '';
  const names = Object.keys(plans.s);
  $('sdays').innerHTML = DAYS.map((d, i) => [d, i]).slice(1).concat([['Sunday', 0]]).map(([d, i]) =>
    `<label>${d}<select data-d="${i}"><option value="">Rest</option>${
      names.map((n) => `<option${plans.d[i] === n ? ' selected' : ''}>${esc(n)}</option>`).join('')
    }</select></label>`
  ).join('');
  $('sses').innerHTML =
    names.map((n) =>
      `<div class="ex"><div class="top"><h2>${esc(n)}</h2><button class="x" data-s="${
        esc(n)
      }">Remove</button></div><p>${
        plans.s[n].map((e) => esc(e[0]) + ' × ' + e[1]).join(', ') || 'No exercises yet.'
      }</p></div>`
    ).join('') || '<p>No sessions yet. Add one below.</p>';
  $('sgear').innerHTML = ticks(GEAR, own.noGear);
  $('splates').innerHTML = ticks(PLATES, own.noPlates);
  $('fyous').textContent = $('who').value;
  $('fplans').textContent = count(plans.d.filter(Boolean).length, 'day') + ' a week';
  $('fsess').textContent = names.length;
  $('fgyms').textContent = own.noGear.length ? own.noGear.length + ' left out' : 'Everything';
  $('fnewss').textContent = VER;
  const b = store.get('backup', 0);
  $('fbacks').textContent = me && b ? nice(b) : '';
  $('blast').textContent = me
    ? (b ? 'Last backup: ' + nice(b) + '. ' : 'No backup yet. ') +
      'Save one every few weeks, in Files, Drive or a message to yourself.'
    : 'Moving from another phone? Pick your backup file here.';
}
// Settings is a menu: opening one part closes the others
const menu = [...$('settings').querySelectorAll(':scope > .fold')];
menu.forEach((part) =>
  part.addEventListener('toggle', () => {
    if (!me || !part.open) return;
    menu.forEach((other) => other !== part && (other.open = false));
    if (part.getBoundingClientRect().top < 0) part.scrollIntoView();
  })
);
document.querySelectorAll('[data-open]').forEach((link) =>
  link.onclick = () => $(link.dataset.open).open = true
);
const saveMe = () => {
  if (me) {
    me = { goal: $('sgoal').value, gw: num($('sgw').value) };
    store.set('me', me);
  }
};
$('sname').oninput = () => {
  $('who').value = $('fyous').textContent = $('sname').value;
  store.set('who', $('sname').value);
};
$('sgoal').onchange = saveMe;
$('srest').onchange = () => store.set('rest', +$('srest').value);
$('sbeep').onchange = () => {
  store.set('beep', $('sbeep').value === '1');
  unlockSound();
  beep();
};
$('stable').onclick = () =>
  list.length
    ? give(new Blob([csv(list)], { type: 'text/csv' }), 'raj-mode-workouts-' + today() + '.csv')
    : say('No workouts to put in a table yet.');
$('splans').onclick = () =>
  Object.keys(plans.s).length
    ? give(
      new Blob([JSON.stringify({ app: 'gym-card', v: 1, kind: 'plan', plans })], {
        type: 'application/json',
      }),
      'raj-mode-plan.json',
    )
    : say('Your plan has no sessions yet.');
$('sgw').oninput = saveMe;
const idle = () => !sets(draft) && !draft.id && !draft.start,
  redraft = () => {
    if (idle()) draft = fresh();
    drawLog();
  };
$('sgo').onclick = () => {
  if (!canSave) return say('Nothing can be saved in this browser yet. See the note above.');
  me = {};
  store.set('ver', VER);
  saveMe();
  plans = starter($('splan').value);
  savePlans();
  redraft();
  navigator.storage?.persist?.().catch(() => {});
  Object.keys(plans.s).length ? location.hash === '#log' ? show() : location.hash = 'log' : drawSet();
};
const twice = (b, t, f) => {
  const o = b.textContent;
  b.onclick = () => {
    if (b.textContent === t) return b.textContent = o, f();
    b.textContent = t;
    setTimeout(() => b.textContent = o, 3500);
  };
};
const usePlans = (next) => {
  if (Object.keys(plans.s).length) store.set('plans-old', plans);
  plans = next;
  savePlans();
  redraft();
  drawSet();
  say('Plan switched. Your past workouts are still here.');
};
twice($('sswap'), 'Tap again to replace your sessions', () => usePlans(starter($('splan').value)));
twice($('sback'), 'Tap again to replace your sessions', () => {
  const old = store.get('plans-old', null);
  if (goodPlans(old)) usePlans(tidy(old));
});
twice($('sdel'), 'Tap again to delete everything', () => {
  Object.keys(localStorage).filter((k) => k.startsWith('gc-')).forEach((k) => localStorage.removeItem(k));
  location.hash = '';
  location.reload();
});
$('sdays').onchange = (e) => {
  plans.d[e.target.dataset.d] = e.target.value;
  savePlans();
  redraft();
  drawSet();
};
$('sses').onclick = (e) => {
  const n = e.target.dataset.s;
  if (n === undefined) return;
  if (e.target.textContent !== 'Tap again to remove') {
    e.target.textContent = 'Tap again to remove';
    return;
  }
  delete plans.s[n];
  plans.d = plans.d.map((d) => d === n ? '' : d);
  savePlans();
  redraft();
  drawSet();
};
$('sadd').onclick = () => {
  const from = $('scopy').selectedOptions[0], n = $('snew').value.trim() || from.dataset.n;
  if (!n || n === 'Empty' || n === '__proto__') return say('Type a name for the session.');
  if (plans.s[n]) return say('You already have a session called ' + n + '. Type another name.');
  plans.s[n] = from.value ? exercises(from.value) : [];
  savePlans();
  $('snew').value = $('scopy').value = '';
  say(n + ' added. Pick a day for it in Your week.');
  drawLog();
  drawSet();
};
const due = () => {
  const b = store.get('backup', ''), trouble = syncTrouble();
  $('stuck').hidden = !trouble;
  $('stuckt').textContent = trouble;
  $('due').hidden = syncOn() && !trouble || list.filter((w) => w.date > b).length < 12;
};
$('bout').onclick = async () => {
  const d = {
    app: 'gym-card',
    v: 1,
    saved: today(),
    who: $('who').value,
    me,
    plans,
    aims,
    notes,
    workouts: load('workouts'),
    food: load('food'),
    weights: load('weights'),
    sizes: load('sizes'),
    rests,
    coach: own,
  };
  if (
    await give(
      new Blob([JSON.stringify(d)], { type: 'application/json' }),
      'raj-mode-backup-' + today() + '.json',
    )
  ) {
    store.set('backup', today());
    drawSet();
    due();
  }
};
// a backup file can come from anyone, so only known fields of the right kind get in
const okDate = (d) => {
    if (!/^20\d\d-\d\d-\d\d$/.test(d)) return false;
    const [y, m, n] = d.split('-').map(Number), t = new Date(y, m - 1, n);
    return t.getMonth() === m - 1 && t.getDate() === n;
  },
  str = (v, n) => whole(String(v ?? '').slice(0, n)),
  arr = (v) => Array.isArray(v) ? v : [],
  mm = (m) => str(m, 60).split(' ').filter((x) => x === 't' || MUS.includes(x)).join(' ');
const CLEAN = {
  workouts: (w) =>
    w && okDate(w.date) && w.id && {
      id: str(w.id, 40).replace(/\//g, '_'),
      ses: str(w.ses, 30),
      date: w.date,
      mins: num(w.mins),
      at: num(w.at),
      items: arr(w.items).slice(0, 40).map((e) => ({
        n: str(e?.n, 60),
        m: mm(e?.m),
        ...([1, 2, 3].includes(e?.f) && { f: e.f }),
        sets: arr(e?.sets).slice(0, 40).map((x) => ({ kg: num(x?.kg), r: num(x?.r) })),
      })),
    },
  food: (f) =>
    f && okDate(f.date) && f.id &&
    { id: str(f.id, 40).replace(/\//g, '_'), date: f.date, t: str(f.t, 120), ...parts(f) },
  weights: (w) => w && okDate(w.date) && num(w.kg) && { date: w.date, kg: num(w.kg) },
  sizes: (x) =>
    x && okDate(x.date) && SIZES.includes(x.of) && num(x.cm) &&
    { id: x.date + ' ' + x.of, date: x.date, of: x.of, cm: num(x.cm) },
};
const plansFrom = (d) => {
  const sessions = d.plans?.s;
  if (!sessions || typeof sessions !== 'object' || !Object.keys(sessions).length) return null;
  const row = (x) => [str(x?.[0], 60), Math.min(20, Math.max(1, Math.round(num(x?.[1])))), mm(x?.[2])];
  return tidy({
    s: Object.fromEntries(
      Object.entries(sessions).slice(0, 30).map(([k, v]) => [str(k, 30), arr(v).slice(0, 40).map(row)]),
    ),
    d: arr(d.plans.d),
  });
};
$('bin').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = '';
  let d;
  try {
    d = JSON.parse(await f.text());
    if (d?.app !== 'gym-card') throw 0;
  } catch {
    return say('That is not a Raj Mode backup file.');
  }
  try {
    // a shared plan may only bring a plan; a file with someone's records needs a clear yes
    if (d.kind === 'plan') d = { plans: d.plans };
    const mine = Object.keys(KEY).some((c) => load(c).length) ||
        [notes, rests, own.goals, own.rules].some((o) => Object.keys(o).length),
      holds = [
        ...Object.keys(KEY).map((c) => arr(d[c]).length),
        ...[d.notes, d.rests, d.coach?.goals, d.coach?.rules].map((o) => Object.keys(o ?? {}).length),
      ]
        .some(Boolean);
    if (
      mine && holds && !confirm(
        'This is a full backup with ' + count(arr(d.workouts).length, 'workout') +
          '. It is added to what is on this phone, and replaces entries that match. Only go on if it is your own backup.',
      )
    ) return say('Nothing was changed.');
    if (!holds && !d.plans) return say('There is nothing to restore in that file.');
    let n = 0, all = 0;
    for (const c in KEY) {
      if (!arr(d[c]).length) continue;
      const m = new Map(load(c).map((x) => [x[KEY[c]], x]));
      arr(d[c]).map(CLEAN[c]).filter(Boolean).forEach((x) => {
        m.set(x[KEY[c]], x);
        all++;
        if (c === 'workouts') n++;
      });
      put(c, [...m.values()]);
      localStorage.removeItem('gc-damaged-' + c);
    }
    const nn = clean(d.notes);
    if (Object.keys(nn).length) {
      Object.assign(notes, nn);
      store.set('notes', notes);
    }
    Object.assign(rests, cleanRests(d.rests));
    store.set('rests', rests);
    if (d.coach) {
      const c = cleanCoach(d.coach);
      Object.assign(own.goals, c.goals);
      Object.assign(own.rules, c.rules);
      if (!me) Object.assign(own, { noGear: c.noGear, noPlates: c.noPlates });
      saveOwn();
    }
    if (okDate(d.saved) && d.saved <= today() && d.saved > store.get('backup', '')) {
      store.set('backup', d.saved);
    }
    const filePlans = plansFrom(d);
    let more = '';
    if (me && filePlans && JSON.stringify(filePlans) !== JSON.stringify(plans)) {
      store.set('plans-old', filePlans);
      more = ' To use its plan too, open Settings, Workout plan, and tap Use my saved plan.';
    }
    if (!me) {
      store.set('ver', VER);
      me = { goal: ['gain', 'lose', 'keep'].includes(d.me?.goal) ? d.me.goal : 'gain', gw: num(d.me?.gw) };
      store.set('me', me);
      $('who').value = str(d.who, 22);
      store.set('who', $('who').value);
      if (filePlans) {
        plans = filePlans;
        savePlans();
      }
      for (const k in aims) aims[k] = num(d.aims?.[k]);
      store.set('aims', aims);
      [['ftar', 'tar'], ['fpt', 'pt'], ['fburn', 'burn']].forEach(([i, k]) => $(i).value = aims[k] || '');
    }
    reload();
    redraft();
    drawLog();
    due();
    if (!all) {
      drawSet();
      location.hash = '#' + (more ? 'settings' : 'log');
      if (!filePlans) return say('Your settings are restored.');
      return say(
        more
          ? 'Plan added. In Settings, open Workout plan and tap Use my saved plan.'
          : 'Your plan is ready.',
      );
    }
    location.hash = 'history';
    say('Restored ' + n + (n === 1 ? ' workout.' : ' workouts.') + more);
  } catch {
    say('Could not restore it. This phone may be out of storage.');
  }
};

// ===== Screens and start-up =====
const VIEWS = ['log', 'form', 'library', 'card', 'food', 'weight', 'history', 'settings'];
const view = () => {
  const h = location.hash.slice(1);
  return !me ? 'settings' : VIEWS.includes(h) ? h : 'log';
};
startFoodPhoto({
  add: (foods) => {
    const at = Date.now(), added = foods.map((f, n) => ({ id: 'f' + at + '_' + n, date: fday, ...f }));
    try {
      put('food', [...load('food'), ...added]);
    } catch {
      say('Could not save that. This phone may be out of storage.');
      return false;
    }
    items = [...items, ...added];
    drawFood();
    say(count(added.length, 'food') + ' added.');
    return true;
  },
});
startLibrary({
  add: (n) => {
    if (addExercise(n, EX[n])) say(n + ' added to your workout in Log.');
  },
  live: (form) => {
    location.hash = 'form';
    openLive(form);
  },
  missing: () => own.noGear,
});
// keep the list as it is when it was opened for one exercise
const drawLibraryOnce = () => $('blist').childElementCount || drawLibrary(own.noGear);
$('gobrowse').onclick = () => {
  $('bfind').value = $('bmus').value = '';
  drawLibrary(own.noGear);
};
$('golive').onclick = () => openLive(draft.items.map((e) => guideFor(e.n)?.form).find(Boolean));
function show() {
  const v = view();
  if (v !== 'form') resetForm();
  if (v !== 'food') closePhoto();
  for (const i of VIEWS) $(i).hidden = i !== v;
  document.querySelector('nav').hidden = !me;
  document.querySelectorAll('nav a').forEach((a) =>
    a.hash === '#' + (v === 'form' || v === 'library' ? 'log' : v)
      ? a.setAttribute('aria-current', 'page')
      : a.removeAttribute('aria-current')
  );
  scrollTo(0, 0);
  v === 'form'
    ? showForm()
    : v === 'library'
    ? drawLibraryOnce()
    : v === 'food'
    ? drawFood()
    : v === 'weight'
    ? drawWeight()
    : v === 'settings'
    ? drawSet()
    : v === 'history'
    ? drawProg()
    : paint();
}
addEventListener('hashchange', () => {
  if (Date.now() - saidAt() > 1500) $('msg').hidden = true;
  show();
});
function reload() {
  list = order(load('workouts'));
  items = load('food');
  kgs = load('weights');
  cms = load('sizes');
  if (cur) cur = list.find((w) => w.id === cur.id) || null;
  picks();
}
// ===== Sync =====
const readAll = () => {
  // load moves an unreadable list aside, so look for the list only after loading it
  const lists = Object.keys(KEY).map((c) => [c, load(c)]).filter(([c]) =>
    localStorage.getItem('gc-' + c) !== null
  );
  return tidyAll({
    ...Object.fromEntries(lists),
    me,
    plans,
    aims,
    notes,
    rests,
    coach: own,
    who: $('who').value,
  });
};
// the shared copy goes through the same checks as a backup file
const tidyAll = (d) => ({
  ...Object.fromEntries(
    Object.keys(KEY).filter((c) => Array.isArray(d[c])).map((c) => [c, d[c].map(CLEAN[c]).filter(Boolean)]),
  ),
  ...(d.me &&
    { me: { goal: ['gain', 'lose', 'keep'].includes(d.me.goal) ? d.me.goal : 'gain', gw: num(d.me.gw) } }),
  ...(plansFrom(d) && { plans: plansFrom(d) }),
  ...(d.aims && { aims: { tar: num(d.aims.tar), pt: num(d.aims.pt), burn: num(d.aims.burn) } }),
  notes: clean(d.notes),
  rests: cleanRests(d.rests),
  ...(d.coach && { coach: cleanCoach(d.coach) }),
  ...(str(d.who, 22) && { who: str(d.who, 22) }),
});
const refill = (target, from) => {
  for (const k in target) delete target[k];
  Object.assign(target, from);
};
const writeAll = (d) => {
  try {
    for (const c in KEY) {
      localStorage.setItem('gc-' + c, JSON.stringify(d[c]));
      localStorage.removeItem('gc-damaged-' + c);
    }
  } catch {
    return false;
  }
  if (d.me) {
    if (!me) store.set('ver', VER);
    store.set('me', me = d.me);
  }
  if (d.plans && JSON.stringify(d.plans) !== JSON.stringify(plans)) {
    if (Object.keys(plans.s).length) store.set('plans-old', plans);
    plans = d.plans;
    savePlans();
  }
  refill(notes, d.notes);
  store.set('notes', notes);
  refill(rests, d.rests);
  store.set('rests', rests);
  if (d.coach) {
    Object.assign(own, d.coach);
    saveOwn();
  }
  if (d.aims) {
    Object.assign(aims, d.aims);
    store.set('aims', aims);
    [['ftar', 'tar'], ['fpt', 'pt'], ['fburn', 'burn']].forEach(([i, k]) => $(i).value = aims[k] || '');
  }
  if (d.who) {
    $('who').value = d.who;
    store.set('who', d.who);
  }
  const y = scrollY;
  reload();
  redraft();
  due();
  if (!['form', 'library'].includes(view())) show();
  scrollTo(0, y);
  return true;
};
addEventListener('storage', () => {
  reload();
  if (view() !== 'log' && view() !== 'settings') show();
});
let day = today();
addEventListener('visibilitychange', () => {
  clock();
  awake();
  if (document.hidden || day === today()) return;
  day = today();
  fday = day;
  if (editing) clearFood();
  $('wday').value = '';
  redraft();
  show();
});
const canSave = (() => {
  try {
    localStorage.setItem('gc-test', '1');
    localStorage.removeItem('gc-test');
    return true;
  } catch {
    return false;
  }
})();
$('blocked').hidden = canSave;
addEventListener(
  'error',
  () => say('Something went wrong. What you saved is still here. Close Raj Mode and open it again.'),
);
$('upd').hidden = !me || store.get('ver', '1.0') === VER;
reload();
drawLog();
due();
show();
// Ask the browser not to clear the saved data by itself when the device runs low on space.
if (me) navigator.storage?.persist?.().catch(() => {});
startSync({ read: readAll, tidy: tidyAll, write: writeAll, changed: due });
if (
  Object.keys(KEY).some((c) =>
    store.get('damaged-' + c, null) !== null || (() => {
      try {
        return localStorage.getItem('gc-damaged-' + c);
      } catch {
        return null;
      }
    })()
  )
) say('Some saved data could not be read. Restore your last backup in Settings.');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // A phone can keep the app paused for days, so look for a new version each time it comes back.
  const worker = navigator.serviceWorker, updating = !!worker.controller;
  worker.register('sw.js').then((registration) =>
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    })
  ).catch(() => {});
  worker.addEventListener('controllerchange', () => $('ready').hidden = !updating);
  $('reload').onclick = () => location.reload();
}
