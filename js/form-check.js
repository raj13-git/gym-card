// Form check screen: traces joints in a video, or live from the camera. Nothing is uploaded or kept.
// The tracker is Google's MediaPipe (Apache 2.0). It tries to send usage numbers to Google, but the page's
// security rule only lets it talk to this site.
import { $, count, esc, font, give, HOT, newCanvas, say, text, today } from './helpers.js';

const TRACKER = new URL('../vendor/mediapipe-1.5.0/', import.meta.url).href;
const SIDE_ON = 'Film from the side with your whole body in view, feet included. ' +
  'Stand the phone still at about hip height.';
const HOW = {
  squat: SIDE_ON,
  rdl: SIDE_ON,
  press: 'Film from the side or a little in front, with your hips, elbows and hands in view the whole time.',
};
const MAX_VIDEO = 90; // seconds
const MAX_LIVE = 180;
const MAX_SIDE = 640; // pixels, enough for the tracker and light on the phone

let form = null; // form-analysis.js, loaded on first use
let tracker = null;
let trackerTime = 0; // the tracker needs a clock that only goes up
let job = 0; // goes up on every new start or stop, so older work knows it is out of date
let result = null; // {lift, side, reps, frames} for a video, plus {pictures} for the camera
let camera = null;
let screenLock = null;
let endLive = null;

const video = $('fv');
const canvas = $('fcan');
const status = (message) => $('fstat').textContent = message;
const lift = () => $('flift').value;

// ===== Loading =====
async function loadTracker() {
  form ??= await import('./form-analysis.js');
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

function fail(message) {
  resetForm();
  status(message);
}

// Loads the tracker and sizes the picture. Returns false if it failed or the person moved on.
async function prepare(id) {
  status(tracker ? 'Starting.' : 'Getting the tracker ready. The first time it downloads about 20 MB.');
  try {
    await loadTracker();
  } catch {
    if (id === job) {
      fail(
        'The tracker could not start. Check your internet and try again. ' +
          'If it keeps failing, this phone or browser may be too old for it.',
      );
    }
    return false;
  }
  if (id !== job) return false;
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.hidden = $('fstop').hidden = false;
  $('fstat').scrollIntoView({ block: 'start' });
  return true;
}

// ===== Tracking and drawing =====
function track() {
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(video, 0, 0, canvas.width, canvas.height);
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

  const joints = form.sideOf(points, side), main = form.MAIN[name].map((joint) => joints[joint]);
  if (!main.every(clear)) return;
  line(main[0], main[1], HOT, 5);
  line(main[1], main[2], HOT, 5);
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

async function checkLive() {
  resetForm();
  const id = job, name = lift();
  if (!navigator.mediaDevices?.getUserMedia) {
    return fail('This browser cannot use the camera here. Pick a video instead.');
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: $('fcam').value, width: { ideal: 1280 }, height: { ideal: 720 } },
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
  if (id !== job || !await prepare(id)) return;
  navigator.wakeLock?.request('screen').then((lock) => id === job ? screenLock = lock : lock.release())
    .catch(() => {});

  const frames = [], pictures = [], start = performance.now();
  let best = null, reps = 0;
  const finish = () => {
    if (id !== job) return;
    endLive = null;
    job++;
    camera?.getTracks().forEach((track) => track.stop());
    camera = null;
    screenLock?.release().catch(() => {});
    screenLock = null;
    video.srcObject = null;
    showResult(frames, name, pictures);
  };
  endLive = finish;
  camera.getVideoTracks()[0].onended = finish;

  const step = () => {
    if (id !== job) return;
    const time = (performance.now() - start) / 1000;
    if (time > MAX_LIVE) return finish();
    // the phone was turned: carry on with the new shape
    const wide = video.videoWidth > video.videoHeight;
    if (wide !== (canvas.width > canvas.height) && video.videoWidth !== video.videoHeight) {
      [canvas.width, canvas.height] = [canvas.height, canvas.width];
    }
    let points;
    try {
      points = track();
    } catch {
      return fail('The check stopped partway. Try again.');
    }
    frames.push({ t: time, p: points });
    const side = form.nearSide(frames.slice(-15), name);
    drawTrace(points, side, name);

    // keep the picture of the hardest moment of the rep that is going on
    const effort = points ? form.effort(points, side, name) : 0;
    if (effort > (best?.effort ?? 0)) best = { effort, time, picture: copyOf(canvas) };
    const found = form.analyse(frames, name).reps;
    if (found.length > reps) {
      reps = found.length;
      if (best) pictures.push(best);
      best = null;
      if ($('fsay').checked) speak(String(reps));
    }
    bigCount(reps);
    status(
      points
        ? 'Tracking. Tap Finish after your set.'
        : 'Looking for you. Step back until your whole body shows.',
    );
    nextFrame(step);
  };
  $('fstop').textContent = 'Finish';
  nextFrame(step);
}

function copyOf(source) {
  const [copy, pen] = newCanvas(source.width, source.height);
  pen.drawImage(source, 0, 0);
  return copy;
}

function bigCount(n) {
  const pen = canvas.getContext('2d'), unit = Math.max(canvas.width, canvas.height) / MAX_SIDE;
  pen.shadowColor = '#000';
  pen.shadowBlur = 12 * unit;
  text(pen, String(n), 20 * unit, 82 * unit, font(84 * unit, 700));
  pen.shadowBlur = 0;
}

function speak(words) {
  try {
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(words));
  } catch { /* counting out loud is a nicety */ }
}

// ===== Result =====
function showResult(frames, name, pictures) {
  const found = form.analyse(frames, name), n = found.reps.length;
  result = { frames, lift: name, side: found.side, reps: found.reps, pictures };
  const badAngle = form.LIFTS[name].side && found.front, notes = [];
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
      'This looks filmed from the front or back. Angles are only fair from the side, so they are left out.',
    ]);
  }
  if (!n) {
    notes.push([
      'No full reps found',
      'Check that the right exercise is picked and that your whole body is in view. ' +
      'Very shallow reps are not counted.',
    ]);
  } else if (!badAngle) {
    notes.push(...found.notes);
    notes.push(['Angles', '180° is a straight joint. Expect them to be off by several degrees.']);
  }
  $('fnotes').innerHTML = notes.map(([title, words]) => `<p><b>${esc(title)}</b>${esc(words)}</p>`).join('');
  $('freps').innerHTML = found.reps.map((_, i) => `<button data-r="${i}">Rep ${i + 1}</button>`).join('');
  $('fplay').hidden = !!pictures;
  $('fshare').hidden = !frames.some((frame) => frame.p);
  $('fstop').hidden = true;
  $('fres').hidden = false;
  status(n ? count(n, 'rep') + ' counted.' : '');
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
const explain = () => $('fhow').textContent = HOW[lift()];
explain();
$('flift').onchange = () => {
  explain();
  if (!result && $('fstop').hidden) return;
  resetForm();
  status('Start again for this exercise.');
};
$('fvid').onchange = (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  $('fstop').textContent = 'Stop';
  if (file) checkVideo(file);
};
$('flive').onclick = checkLive;
$('fstop').onclick = () => endLive ? endLive() : fail('Stopped.');
$('freps').onclick = (event) => {
  const i = event.target.dataset.r;
  if (i !== undefined && result) showRep(+i);
};
$('fplay').onclick = playTraced;
$('fshare').onclick = sharePicture;
video.onplay = () => $('fplay').textContent = 'Pause';
video.onpause = () => $('fplay').textContent = 'Play with tracing';
document.addEventListener('visibilitychange', () => document.hidden && endLive?.());
