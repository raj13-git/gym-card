// Form check screen: traces joints in a video, or live from the camera. Nothing is uploaded or kept.
// The tracker is Google's MediaPipe (Apache 2.0). It tries to send usage numbers to Google, but the page's
// security rule only lets it talk to this site.
import * as form from './form-analysis.js';
import { playDemo } from './form-demo.js';
import { guideFor } from './guides.js';
import { $, count, esc, font, give, HOT, newCanvas, say, store, text, today } from './helpers.js';

const TRACKER = new URL('../vendor/mediapipe-1.5.0/', import.meta.url).href;
const WHERE = {
  side: 'Stand the phone still, to your side, about as high as your hips when you stand.',
  front: 'Stand the phone still, in front of you, about as high as your chest.',
  any: 'Stand the phone still, to your side or in front of you.',
};
const GOAL = '#5fd38a'; // the traced joints turn this colour when the rep is far enough
const MAX_VIDEO = 90; // seconds
const MAX_LIVE = 180;
const MAX_SIDE = 640; // pixels, enough for the tracker and light on the phone

let tracker = null;
let trackerTime = 0; // the tracker needs a clock that only goes up
let job = 0; // goes up on every new start or stop, so older work knows it is out of date
let result = null; // {lift, side, reps, frames} for a video, plus {pictures} for the camera
let camera = null;
let screenLock = null;
let endLive = null;
let stopDemo = () => {};
let facing = store.get('cam', 'user') === 'environment' ? 'environment' : 'user';

const video = $('fv');
let canvas = $('fcan'); // the live camera has its own
const status = (message) => $('fstat').textContent = message;
const lift = () => $('flift').value;

// ===== Loading =====
async function loadTracker() {
  if (tracker) return;
  const { PoseLandmarker } = await import(TRACKER + 'vision_bundle.mjs');
  tracker = await PoseLandmarker.createFromOptions({
    wasmLoaderPath: TRACKER + 'vision_wasm_internal.js',
    wasmBinaryPath: TRACKER + 'vision_wasm_internal.wasm',
  }, {
    baseOptions: { modelAssetPath: TRACKER + 'pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
}

function once(name, wait) {
  return new Promise((resolve, reject) => {
    const finish = (settle) => {
      clearTimeout(timer);
      video.removeEventListener(name, good);
      video.removeEventListener('error', bad);
      settle();
    };
    const good = () => finish(resolve), bad = () => finish(reject);
    const timer = setTimeout(bad, wait);
    video.addEventListener(name, good);
    video.addEventListener('error', bad);
  });
}

const nextFrame = (then) =>
  video.requestVideoFrameCallback
    ? video.requestVideoFrameCallback((_, info) => then(info.mediaTime))
    : requestAnimationFrame(() => then(video.currentTime));

// Ends whatever is running and clears the screen. Safe to call at any time.
export function resetForm() {
  job++;
  endLive = null;
  closeLive();
  video.pause();
  camera?.getTracks().forEach((track) => track.stop());
  camera = null;
  screenLock?.release().catch(() => {});
  screenLock = null;
  video.srcObject = null;
  if (video.src) {
    URL.revokeObjectURL(video.src);
    video.removeAttribute('src');
    video.load();
  }
  result = null;
  for (const id of ['fres', 'fcan', 'fstop']) $(id).hidden = true;
  status('');
}

function closeLive() {
  $('live').hidden = true;
  document.body.classList.remove('filming');
  canvas = $('fcan');
  if (location.hash === '#form') showDemo($('fdemo'));
  else stopDemo();
}

function showDemo(where) {
  stopDemo();
  stopDemo = playDemo(where, lift());
}

function fail(message) {
  resetForm();
  status(message);
}

function fitCanvas() {
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
}

const NO_TRACKER = 'The tracker could not start. Check your internet and try again. ' +
  'If it keeps failing, this phone or browser may be too old for it.';

// Loads the tracker and sizes the picture. Returns false if it failed or the person moved on.
async function prepare(id) {
  status(tracker ? 'Starting.' : 'Getting the tracker ready. The first time it downloads about 20 MB.');
  try {
    await loadTracker();
  } catch {
    if (id === job) {
      fail(NO_TRACKER);
    }
    return false;
  }
  if (id !== job) return false;
  fitCanvas();
  canvas.hidden = $('fstop').hidden = false;
  $('fstat').scrollIntoView({ block: 'start' });
  return true;
}

// ===== Tracking and drawing =====
function paint(mirrored) {
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (mirrored) pen.setTransform(-1, 0, 0, 1, canvas.width, 0);
  pen.drawImage(video, 0, 0, canvas.width, canvas.height);
  pen.setTransform(1, 0, 0, 1, 0, 0);
}

function track() {
  trackerTime = Math.max(trackerTime + 1, Math.round(performance.now()));
  const points = tracker.detectForVideo(canvas, trackerTime).landmarks[0];
  return points
    ? points.map((q) => ({ x: q.x * canvas.width, y: q.y * canvas.height, v: q.visibility ?? 1 }))
    : null;
}

function drawTrace(points, side, name) {
  if (!points) return;
  const pen = canvas.getContext('2d'), unit = Math.max(canvas.width, canvas.height) / MAX_SIDE;
  const clear = (q) => q.v > .5;
  const line = (a, b, colour, width) => {
    if (!clear(a) || !clear(b)) return;
    pen.strokeStyle = colour;
    pen.lineWidth = width * unit;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(a.x, a.y);
    pen.lineTo(b.x, b.y);
    pen.stroke();
  };
  form.BONES.forEach(([a, b]) => line(points[a], points[b], 'rgba(255,255,255,.75)', 2.5));

  const joints = form.sideOf(points, side), main = form.LIFTS[name].main.map((joint) => joints[joint]);
  const colour = form.onGoal(points, side, name) ? GOAL : HOT;
  if (!main.every(clear)) return;
  line(main[0], main[1], colour, 5);
  line(main[1], main[2], colour, 5);
  pen.fillStyle = '#fff';
  for (const q of main) {
    pen.beginPath();
    pen.arc(q.x, q.y, 5 * unit, 0, 7);
    pen.fill();
  }
  label(Math.round(form.angle(...main)) + '°', main[1], unit);
}

function label(words, at, unit) {
  const pen = canvas.getContext('2d'), face = font(24 * unit, 700);
  pen.font = face;
  const width = pen.measureText(words).width + 16 * unit;
  const fits = at.x + 16 * unit + width <= canvas.width;
  const x = fits ? at.x + 16 * unit : at.x - 16 * unit - width;
  pen.fillStyle = 'rgba(0,0,0,.7)';
  pen.fillRect(x, at.y - 17 * unit, width, 34 * unit);
  text(pen, words, x + 8 * unit, at.y + 8 * unit, face);
}

// ===== Check a video =====
async function checkVideo(file) {
  resetForm();
  const id = job, name = lift();
  try {
    video.src = URL.createObjectURL(file);
    video.load();
    if (video.readyState < 2) await once('loadeddata', 15000);
    if (!video.videoWidth) throw new Error('no picture');
  } catch {
    if (id !== job) return;
    return fail(
      'This video could not be opened here. Record it again with the phone camera, or try another one.',
    );
  }
  if (id !== job) return;
  if (isFinite(video.duration) && video.duration > MAX_VIDEO) {
    return fail('That video is longer than 90 seconds. Trim it to one set and try again.');
  }
  if (!await prepare(id)) return;

  const frames = [];
  try {
    await new Promise((done, stop) => {
      let last = -1;
      const step = (time) => {
        if (id !== job) return done();
        try {
          if (time > last) {
            last = time;
            paint();
            const points = track();
            frames.push({ t: time, p: points });
            drawTrace(points, form.nearSide(frames.slice(-15), name), name);
            const part = Math.min(99, Math.round(time / (video.duration || 1) * 100));
            status('Checking your video, ' + part + '%');
          }
          if (video.ended) done();
          else nextFrame(step);
        } catch (error) {
          stop(error);
        }
      };
      video.onended = done;
      video.onerror = stop;
      nextFrame(step);
      video.currentTime = 0;
      video.play().catch(stop);
    });
  } catch {
    if (id === job) fail('The check stopped partway. Keep Raj Mode open while it runs, then try again.');
    return;
  } finally {
    if (id === job) video.onended = video.onerror = null;
  }
  if (id === job) showResult(frames, name);
}

// ===== Check live =====
const CAMERA_PROBLEMS = {
  NotAllowedError:
    'Raj Mode is not allowed to use the camera. Allow it in your phone settings, then try again.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'Another app is using the camera. Close it and try again.',
};

const talk = () => $('lsay').getAttribute('aria-pressed') === 'true';
const tell = (words) => $('lcue').textContent = words;
const newSet = () => ({
  name: lift(),
  frames: [],
  pictures: [], // the hardest moment of each rep
  best: null,
  reps: 0,
  start: performance.now(),
  ready: false, // the camera has seen everything it needs at least once
  place: { now: null, frames: 0, shown: null },
  lastCue: '',
  spoken: 0,
});

// Opens the camera over the whole screen straight away. The tracker can still be loading behind it.
export async function openLive(name) {
  if (name && form.LIFTS[name]) $('flift').value = name;
  explain();
  resetForm();
  const id = job;
  if (!navigator.mediaDevices?.getUserMedia) {
    return fail('This browser cannot use the camera here. Pick a video instead.');
  }
  canvas = $('lcan');
  canvas.width = canvas.height = 1;
  $('live').hidden = false;
  document.body.classList.add('filming');
  $('llift').value = lift();
  $('lcount').textContent = '';
  showDemo($('ldemo'));
  $('ldemo').hidden = false;
  tell('Allow the camera if your phone asks. Nothing is recorded or sent.');
  if (talk()) speak(' '); // a phone only lets an app talk later if it starts from a tap
  $('lclose').focus();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (id !== job) return stream.getTracks().forEach((track) => track.stop());
    camera = stream;
    video.srcObject = stream;
    await video.play();
    if (!video.videoWidth) await once('resize', 5000);
  } catch (error) {
    if (id === job) fail(CAMERA_PROBLEMS[error?.name] ?? 'The camera could not start. Try again.');
    return;
  }
  if (id !== job) return;
  fitCanvas();
  navigator.wakeLock?.request('screen').then((lock) => id === job ? screenLock = lock : lock.release())
    .catch(() => {});
  runLive(id);

  if (!tracker) tell('Getting the tracker ready. The first time it downloads about 20 MB.');
  try {
    await loadTracker();
  } catch {
    if (id === job) fail(NO_TRACKER);
  }
}

function runLive(id) {
  let set = newSet();
  const finish = () => {
    if (id !== job) return;
    const { frames, name, pictures } = set;
    const seen = frames.some((frame) => frame.p), last = copyOf(canvas);
    resetForm();
    if (!seen) return status('The camera did not see you yet. Tap Open live camera to try again.');
    canvas.width = last.width;
    canvas.height = last.height;
    canvas.getContext('2d').drawImage(last, 0, 0);
    canvas.hidden = false;
    showResult(frames, name, pictures);
    $('fstat').scrollIntoView({ block: 'start' });
  };
  endLive = finish;
  camera.getVideoTracks()[0].onended = finish;

  const step = () => {
    if (id !== job) return;
    if (set.name !== lift()) { // another exercise was picked: start a new set
      set = newSet();
      $('lcount').textContent = '';
      $('ldemo').hidden = false;
      showDemo($('ldemo'));
    }
    // the phone was turned: carry on with the new shape
    const wide = video.videoWidth > video.videoHeight;
    if (wide !== (canvas.width > canvas.height) && video.videoWidth !== video.videoHeight) fitCanvas();
    paint(facing === 'user');
    if (tracker) {
      const time = (performance.now() - set.start) / 1000;
      if (time > MAX_LIVE) return finish();
      try {
        coach(set, track(), time);
      } catch {
        return fail('The check stopped partway. Try again.');
      }
    } else set.start = performance.now();
    nextFrame(step);
  };
  nextFrame(step);
}

// One frame of the live check: place first, then reps and what to fix.
function coach(set, points, time) {
  const { name, frames, place } = set, held = !!form.LIFTS[name].hold;
  frames.push({ t: time, p: points });
  const side = form.nearSide(frames.slice(-15), name);

  // only speak up about the place once it has been wrong for a moment, and be slower to interrupt a set
  const fix = form.position(points, canvas.width, canvas.height, name);
  if (fix === place.now) place.frames++;
  else [place.now, place.frames] = [fix, 1];
  if (place.frames >= (set.ready ? 25 : 6) && place.shown !== fix) {
    place.shown = fix;
    if (fix) {
      tell(fix + '.');
      if (time - set.spoken > 3) aloud(set, time, fix);
    } else {
      tell(
        set.ready
          ? 'I can see you again.'
          : held
          ? 'Good position. Hold it.'
          : 'Good position. Start your set.',
      );
      if (!set.ready) aloud(set, time, held ? 'Good position. Hold it.' : 'Good position. Start.');
      set.ready = true;
    }
  }

  const found = form.analyse(frames, name);
  if (held) {
    if (found.now !== set.reps && found.now) {
      set.reps = found.now;
      $('ldemo').hidden = true;
      $('lcount').textContent = found.now + ' s';
      if (found.now % 10 === 0) aloud(set, time, found.now + ' seconds');
    }
    drawTrace(points, side, name);
    return;
  }
  drawTrace(points, side, name);
  // keep the picture of the hardest moment of the rep that is going on
  const effort = points ? form.effort(points, side, name) : 0;
  if (effort > (set.best?.effort ?? 0)) set.best = { effort, picture: copyOf(canvas) };
  if (found.reps.length <= set.reps) return;
  set.reps = found.reps.length;
  set.ready = true;
  if (set.best) set.pictures.push(set.best);
  set.best = null;
  $('ldemo').hidden = true;
  $('lcount').textContent = set.reps;
  const cue = found.wrongView ? '' : form.cue(found.reps.at(-1), name);
  tell(found.wrongView ? 'Counting only. Turn so I can check your form.' : cue ? cue + '.' : 'Good rep.');
  // the same advice is not repeated out loud on every rep
  const repeat = cue && (cue !== set.lastCue || set.reps % 3 === 0);
  aloud(set, time, set.reps + (repeat ? '. ' + cue : ''));
  set.lastCue = cue;
}

function aloud(set, time, words) {
  set.spoken = time;
  if (talk()) speak(words);
}

function copyOf(source) {
  const [copy, pen] = newCanvas(source.width, source.height);
  pen.drawImage(source, 0, 0);
  return copy;
}

function speak(words) {
  try {
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(words));
  } catch { /* talking is optional, the words are on screen too */ }
}

// ===== Result =====
function showResult(frames, name, pictures) {
  const found = form.analyse(frames, name), n = found.reps.length;
  result = { frames, lift: name, side: found.side, reps: found.reps, pictures };
  const { limit, hold } = form.LIFTS[name], badAngle = found.wrongView, notes = [];
  if (found.cover < .6) {
    notes.push([
      'Hard to see you',
      `Your joints were clear only ${Math.round(found.cover * 100)}% of the time, so treat this with care. ` +
      'More light and your whole body in view will help.',
    ]);
  }
  if (badAngle) {
    notes.push([
      'Camera angle',
      (form.LIFTS[name].view === 'side'
        ? 'This looks filmed from the front or back. Angles are only fair from the side'
        : 'This looks filmed from the side. Angles are only fair from the front') + ', so they are left out.',
    ]);
  }
  if (hold && found.secs) notes.push(...found.notes);
  else if (!n) {
    notes.push([
      hold ? 'No plank found' : 'No full reps found',
      'Check that the right exercise is picked and that your whole body is in view.' +
      (hold ? '' : ' Very shallow reps are not counted.'),
    ]);
  } else if (!badAngle) {
    notes.push(...found.notes);
    notes.push(['Angles', '180° is a straight joint. Expect them to be off by several degrees.']);
  }
  if (limit) notes.push(['What the camera cannot check', limit]);
  $('fnotes').innerHTML = notes.map(([title, words]) => `<p><b>${esc(title)}</b>${esc(words)}</p>`).join('');
  $('freps').innerHTML = found.reps.map((_, i) => `<button data-r="${i}">Rep ${i + 1}</button>`).join('');
  $('fplay').hidden = !!pictures;
  $('fshare').hidden = !frames.some((frame) => frame.p);
  $('fstop').hidden = true;
  $('fres').hidden = false;
  status(
    n
      ? count(n, 'rep') + ' counted.'
      : hold && found.secs
      ? 'Held for ' + count(found.secs, 'second') + '.'
      : '',
  );
  showRep(0);
}

const pointsAt = (time) => {
  let nearest = null, gap = .2;
  for (const frame of result.frames) {
    const away = Math.abs(frame.t - time);
    if (away < gap) [gap, nearest] = [away, frame];
  }
  return nearest?.p;
};

function paintVideo() {
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  drawTrace(pointsAt(video.currentTime), result.side, result.lift);
}

async function showRep(i) {
  $('freps').querySelectorAll('button').forEach((button, k) => button.setAttribute('aria-pressed', k === i));
  if (result.pictures) {
    const shot = result.pictures[i]?.picture;
    if (!shot) return;
    canvas.width = shot.width;
    canvas.height = shot.height;
    canvas.getContext('2d').drawImage(shot, 0, 0);
    return;
  }
  const id = job, time = result.reps[i]?.t ?? video.duration / 2;
  video.pause();
  video.currentTime = Math.min(time, Math.max(0, (video.duration || 0) - .05));
  await once('seeked', 4000).catch(() => {});
  if (id === job && result) paintVideo();
}

async function playTraced() {
  if (!result) return;
  if (!video.paused) return video.pause();
  if (video.ended || video.currentTime > video.duration - .2) video.currentTime = 0;
  const step = () => {
    if (!result) return;
    paintVideo();
    if (!video.paused && !video.ended) nextFrame(step);
  };
  try {
    await video.play();
    step();
  } catch {
    say('This video could not be played.');
  }
}

function sharePicture() {
  if (!result) return;
  const scale = Math.max(1, 1080 / canvas.width), n = result.reps.length;
  const [picture, pen] = newCanvas(Math.round(canvas.width * scale), Math.round(canvas.height * scale));
  const { width, height } = picture, unit = width / 1080;
  pen.drawImage(canvas, 0, 0, width, height);
  const shade = pen.createLinearGradient(0, height - 220 * unit, 0, height);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,.8)');
  pen.fillStyle = shade;
  pen.fillRect(0, height - 220 * unit, width, 220 * unit);
  const title = form.LIFTS[result.lift].name + (n ? ', ' + count(n, 'rep') : '');
  text(pen, title, 50 * unit, height - 50 * unit, font(44 * unit, 600));
  text(pen, 'RAJ MODE', 1030 * unit, height - 50 * unit, font(34 * unit, 700), HOT, 'right');
  picture.toBlob(
    (file) => file ? give(file, `raj-mode-form-${today()}.png`) : say('Could not make the picture.'),
    'image/png',
  );
}

// ===== Buttons =====
const GROUPS = [...new Set(Object.values(form.LIFTS).map((l) => l.group))];
$('flift').innerHTML = $('llift').innerHTML = GROUPS.map((group) =>
  `<optgroup label="${group}">${
    Object.entries(form.LIFTS).filter(([, l]) => l.group === group)
      .map(([key, l]) => `<option value="${key}">${l.name}</option>`).join('')
  }</optgroup>`
).join('');
function explain() {
  const l = form.LIFTS[lift()], guide = guideFor(l.name);
  $('fhow').innerHTML = `<ol>${guide.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` +
    `<p><b>Usual mistake</b>${esc(guide.mistake)}</p><p><b>Where to put the phone</b>${WHERE[l.view]}</p>` +
    (l.limit ? `<p><b>What the camera cannot check</b>${esc(l.limit)}</p>` : '');
}
explain();
export const showForm = () => {
  if ($('live').hidden) showDemo($('fdemo'));
};
$('flift').onchange = () => {
  explain();
  const busy = result || !$('fstop').hidden;
  if (busy) resetForm();
  showDemo($('fdemo'));
  if (busy) status('Start again for this exercise.');
};
$('fvid').onchange = (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) checkVideo(file);
};
$('flive').onclick = () => openLive();
$('fstop').onclick = () => fail('Stopped.');
$('llift').onchange = () => {
  $('flift').value = $('llift').value;
  explain();
  tell('');
};
$('lclose').onclick = () => resetForm();
$('ldone').onclick = () => endLive ? endLive() : resetForm();
$('lflip').onclick = () => {
  facing = facing === 'user' ? 'environment' : 'user';
  store.set('cam', facing);
  openLive();
};
$('lsay').setAttribute('aria-pressed', store.get('say', true) !== false);
$('lsay').onclick = () => {
  const on = !talk();
  $('lsay').setAttribute('aria-pressed', on);
  store.set('say', on);
  if (on) speak('Voice on');
  else globalThis.speechSynthesis?.cancel();
};
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('live').hidden) resetForm();
});
$('freps').onclick = (event) => {
  const i = event.target.dataset.r;
  if (i !== undefined && result) showRep(+i);
};
$('fplay').onclick = playTraced;
$('fshare').onclick = sharePicture;
video.onplay = () => $('fplay').textContent = 'Pause';
video.onpause = () => $('fplay').textContent = 'Play with tracing';
document.addEventListener('visibilitychange', () => document.hidden && endLive?.());
