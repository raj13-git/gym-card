// Keeps the same workouts, food and settings on all of a person's devices.
// The shared copy is one file in a private GitHub repository that belongs to them.
import { $, count, say, store, timeLimit } from './helpers.js';

const API = 'https://api.github.com/';
const REPO = 'raj-mode-data';
const FILE = 'raj-mode.json';
const EVERY = 20000; // how often to look for changes while the app is open
const QUIET = 8 * 864e5; // how long sync may go without a good round before the app says so
const LISTS = { workouts: 'id', food: 'id', weights: 'date', sizes: 'id' };
const MAPS = ['notes', 'rests'];
const SINGLES = ['me', 'plans', 'aims', 'coach', 'who'];
const MESSAGES = {
  offline: 'No internet. Your changes are safe here and sync when you are back online.',
  key: 'GitHub no longer accepts the key. Stop syncing, then add a new key.',
  access: 'The key cannot change ' + REPO + '. Make a new key with Contents set to Read and write.',
  public: 'Your ' + REPO + ' repository is public, so nothing was sent. Make it private again on GitHub.',
  limit: 'GitHub asked to slow down. Sync will try again soon.',
  busy: 'GitHub is not answering properly. Sync will try again soon.',
  unread: 'The shared copy could not be read. Nothing was changed on this device.',
  newer: 'Another device has a newer Raj Mode. Close and open the app here to update it.',
  full: 'Changes from your other device do not fit. This device may be out of storage.',
};

const WAITING = {
  typing: 'New changes are waiting. They show when you finish typing.',
  older: 'GitHub is still updating the shared copy. Checking again soon.',
  window: 'Raj Mode is open in another window here, and that one is syncing.',
};

const problem = (kind) => Object.assign(new Error(kind), { kind });

// ===== Joining two copies =====
// the same text for the same content, whatever order its fields are in
const same = (a, b) => stable(a) === stable(b);
const stable = (value) =>
  JSON.stringify(
    value,
    (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
        : v,
  );

// base is what both sides had last time, so a missing entry can be told apart from a new one
function mergeMaps(base, mine, theirs) {
  const merged = new Map();
  for (const key of new Set([...theirs.keys(), ...mine.keys()])) {
    const was = base.get(key), here = mine.get(key), there = theirs.get(key);
    const changedHere = !same(here, was), changedThere = !same(there, was);
    // when both sides changed it, an edit beats a removal, and this device beats the other
    const pick = changedHere && changedThere ? here ?? there : changedHere ? here : there;
    if (pick !== undefined) merged.set(key, pick);
  }
  return merged;
}

const byKey = (list, key) => new Map((list ?? []).map((entry) => [entry[key], entry]));
const entries = (object) => new Map(Object.entries(object ?? {}));

// base is null when this device joins: then everything from both sides is kept
export function merge(base, mine, theirs) {
  const merged = {};
  for (const [name, key] of Object.entries(LISTS)) {
    // a list that is gone was lost, not emptied, so it must not remove the other side's entries
    const was = mine[name] && theirs[name] ? base?.[name] : null;
    merged[name] = [...mergeMaps(byKey(was, key), byKey(mine[name], key), byKey(theirs[name], key)).values()]
      .sort((a, b) => a[key] < b[key] ? -1 : 1);
  }
  for (const name of MAPS) {
    merged[name] = Object.fromEntries(
      mergeMaps(entries(base?.[name]), entries(mine[name]), entries(theirs[name])),
    );
  }
  for (const name of SINGLES) {
    const here = mine[name], there = theirs[name];
    const changedHere = base && !same(here, base[name]);
    merged[name] = changedHere ? here ?? there : there ?? here;
  }
  return merged;
}

// ===== GitHub =====
async function call(path, key, options = {}) {
  let reply;
  try {
    reply = await fetch(API + path, {
      method: options.body ? 'PUT' : 'GET',
      headers: { authorization: 'Bearer ' + key, accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: timeLimit(20000),
      ...(options.body && { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw problem('offline');
  }
  if (reply.ok) {
    try {
      return await reply.json();
    } catch {
      throw problem('busy');
    }
  }
  if (reply.status === 401) throw problem('key');
  if (reply.status === 404) throw problem('missing');
  if (reply.status === 409 || reply.status === 422) throw problem('conflict');
  if (reply.status === 429 || reply.headers.get('x-ratelimit-remaining') === '0') throw problem('limit');
  throw problem(reply.status === 403 ? 'access' : 'busy');
}

const toBase64 = (text) => {
  const bytes = new TextEncoder().encode(text), parts = [];
  for (let i = 0; i < bytes.length; i += 8192) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }
  return btoa(parts.join(''));
};
const fromBase64 = (text) =>
  new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

const filePath = (repo) => 'repos/' + repo + '/contents/' + FILE;

async function download({ key, repo }) {
  let file;
  try {
    file = await call(filePath(repo), key);
  } catch (e) {
    if (e.kind !== 'missing') throw e;
    await call('repos/' + repo, key).catch((x) => {
      throw x.kind === 'missing' ? problem('access') : x;
    });
    return { sha: undefined, data: null };
  }
  // a file over 1 MB comes without its content, which then has its own address
  if (file.encoding !== 'base64') {
    file.content = (await call('repos/' + repo + '/git/blobs/' + file.sha, key)).content;
  }
  try {
    const data = JSON.parse(fromBase64(file.content));
    if (data?.app !== 'gym-card') throw 0;
    return { sha: file.sha, data };
  } catch {
    throw problem('unread');
  }
}

const upload = ({ key, repo }, sha, state, turn) =>
  call(filePath(repo), key, {
    body: {
      message: 'Sync',
      content: toBase64(JSON.stringify({ app: 'gym-card', v: 1, turn, ...state })),
      ...(sha && { sha }),
    },
  });

// ===== One round of syncing =====
// device: read() gives this device's data, tidy(data) lets only good entries in, write(state) saves and shows it,
// changed() is called when sync starts, stops, works or fails
let device, timer = 0, running = false, again = false, status = '', broken = false;
let behind = 0;

const account = () => {
  const saved = store.get('sync', null);
  return saved?.key && saved.repo ? saved : null;
};
export const syncOn = () => !!account();

const typing = () =>
  /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') && !document.hidden;

// only a round that went all the way through may say that everything is in sync
const finished = (state) => {
  store.set('sync-ok', new Date().toLocaleDateString('en-CA')); // like 2026-12-31
  return 'In sync. ' + count(state.workouts.length, 'workout') +
    ' here and in the shared copy. Last checked at ' +
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
    '.';
};
// why sync needs the person, or '' when it is off or working
export function syncTrouble() {
  if (!syncOn()) return '';
  if (broken) return status;
  const ok = store.get('sync-ok', '');
  return ok && Date.now() - new Date(ok) > QUIET
    ? 'Nothing has synced for more than a week. ' + (status || '')
    : '';
}

async function round() {
  const who = account();
  const { sha, data } = await download(who);
  if (account()?.key !== who.key) return ''; // stopped while waiting
  if (data?.v > 1) throw problem('newer');
  const last = store.get('sync-base', null), turn = Number(data?.turn) || 0;
  // GitHub can hand out an older copy for a moment. Taking it would undo the newest changes.
  if (last && data && turn < last.turn && ++behind < 4) return WAITING.older;
  const base = last && data && turn >= last.turn ? last.state : null;
  behind = 0;

  const mine = device.read(), theirs = device.tidy(data ?? {});
  const merged = merge(base, mine, theirs);
  if (!same(merged, merge(mine, mine, mine))) {
    if (typing()) return WAITING.typing; // do not redraw under someone's fingers, the next round takes it
    if (!device.write(merged)) throw problem('full');
  }
  remember(turn, theirs);
  if (data && same(merged, merge(theirs, theirs, theirs))) return finished(merged);
  // the repository can be made public at any time, so look again before anything is sent
  const { private: hidden } = await call('repos/' + who.repo, who.key).catch((e) => {
    throw e.kind === 'missing' ? problem('access') : e;
  });
  if (hidden !== true) throw problem('public');
  if (account()?.key !== who.key) return '';
  await upload(who, sha, merged, turn + 1);
  if (account()?.key !== who.key) return '';
  remember(turn + 1, merged);
  return finished(merged);
}

function remember(turn, state) {
  store.set('sync-base', { turn, state });
  // without this note, removals could not be told apart, so a failed save must not leave an old one
  if (store.get('sync-base', null)?.turn !== turn) localStorage.removeItem('gc-sync-base');
}

async function run() {
  if (!account()) return;
  if (running) return again = true;
  running = true;
  clearTimeout(timer);
  try {
    // two open windows share one storage, so only one of them may sync at a time
    const locked = (job) =>
      navigator.locks
        ? navigator.locks.request('raj-mode-sync', { ifAvailable: true }, (lock) => lock && job())
        : job();
    const result = await locked(async () => {
      for (let tries = 1;; tries++) {
        try {
          return await round();
        } catch (e) {
          // the other device saved in between: join with its copy and try again
          if (e.kind !== 'conflict') throw e;
          if (tries === 4) throw problem('busy');
        }
      }
    });
    status = result ?? WAITING.window;
    broken = false;
  } catch (e) {
    status = MESSAGES[e.kind] ?? MESSAGES.busy;
    broken = !['offline', 'limit', 'busy'].includes(e.kind); // these pass by themselves
  }
  running = false;
  drawSync();
  const soon = again;
  again = false;
  if (soon) syncSoon();
  else if (!document.hidden) timer = setTimeout(run, EVERY);
}

// call after something was saved on this device
export function syncSoon() {
  if (!account()) return;
  if (running) return again = true;
  clearTimeout(timer);
  timer = setTimeout(run, 700);
}

// ===== Settings =====
function drawSync() {
  const on = syncOn();
  $('syoff').hidden = on;
  $('syon').hidden = !on;
  $('systat').textContent = status || 'Checking.';
  $('fsyncs').textContent = !on ? 'Off' : broken ? 'Needs you' : 'On';
  device.changed();
}

async function connect() {
  const key = $('sykey').value.trim();
  if (!/^github_pat_\w{20,255}$/.test(key)) {
    return say(
      key.startsWith('ghp_')
        ? 'That key opens all your repositories. Use the link above to make one for ' + REPO + ' only.'
        : 'That does not look like a GitHub key. It starts with github_pat_.',
    );
  }
  $('sysave').disabled = true;
  try {
    const { login } = await call('user', key);
    const repo = await call('repos/' + login + '/' + REPO, key);
    if (repo.private !== true) {
      return say(
        'Your ' + REPO + ' repository is public. Make it private first, so nobody else can read it.',
      );
    }
    localStorage.removeItem('gc-sync-base');
    localStorage.removeItem('gc-sync-ok');
    store.set('sync', { key, repo: login + '/' + REPO });
  } catch (e) {
    return say(
      e.kind === 'key'
        ? 'GitHub did not accept that key. Copy it again.'
        : e.kind === 'missing'
        ? 'The key cannot see ' + REPO + '. Choose that repository when you make the key.'
        : MESSAGES[e.kind] ?? MESSAGES.busy,
    );
  } finally {
    $('sysave').disabled = false;
  }
  if (!syncOn()) return say('Could not save that. This device may be out of storage.');
  $('sykey').value = '';
  $('sykey').blur();
  status = '';
  broken = false;
  drawSync();
  await run();
  say(status.startsWith('In sync') ? 'Sync is on. Do the same on your other device.' : status);
}

function stop() {
  localStorage.removeItem('gc-sync');
  localStorage.removeItem('gc-sync-base');
  localStorage.removeItem('gc-sync-ok');
  clearTimeout(timer);
  status = '';
  broken = false;
  drawSync();
  say('Sync is off here. Your data stays on this device and in ' + REPO + '.');
}

export function startSync(app) {
  device = app;
  $('sysave').onclick = connect;
  $('synow').onclick = run;
  $('systop').onclick = stop;
  addEventListener('online', run);
  document.addEventListener('visibilitychange', run);
  drawSync();
  run();
}
