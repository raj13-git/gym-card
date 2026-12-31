// Small tools shared by every screen.

// ===== Text, numbers and dates =====
const $ = (i) => document.getElementById(i),
  esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';');
// drops half an emoji, which a cut name or a bad file can hold and which breaks links
const whole = (s) => Array.from(String(s ?? '')).filter((c) => !/^[\ud800-\udfff]$/.test(c)).join('');
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return isFinite(n) && n > 0 ? n : 0;
};
const fmt = (n) => Math.round(n).toLocaleString('en-IN'), k1 = (n) => String(Math.round(n * 10) / 10);
const pad = (n) => String(n).padStart(2, '0'),
  today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
const nice = (s) => {
  const [y, m, d] = s.split('-');
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(+y !== new Date().getFullYear() && { year: 'numeric' }),
  }).replace(',', '');
};
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('gc-' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('gc-' + k, JSON.stringify(v));
    } catch { /* storage is full or blocked; the start-up check tells the person */ }
  },
};
let mt, said = 0;
const saidAt = () => said;
// undo, when given, puts back what was just removed
const say = (t, undo) => {
  said = Date.now();
  $('msg').textContent = t;
  if (undo) {
    const b = document.createElement('button');
    b.textContent = 'Undo';
    b.onclick = () => {
      $('msg').hidden = true;
      undo();
    };
    $('msg').append(b);
  }
  $('msg').hidden = false;
  clearTimeout(mt);
  mt = setTimeout(() => $('msg').hidden = true, Math.max(undo ? 8000 : 4500, t.length * 80));
};
const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// ===== Pictures =====
const HOT = '#ff6a55', GREY = '#a99da0', font = (s, w) => `${w} ${s}px system-ui, -apple-system, sans-serif`;
const newCanvas = (w, h) => {
  const v = document.createElement('canvas');
  v.width = w;
  v.height = h;
  return [v, v.getContext('2d')];
};
const text = (c, t, x, y, f, col = '#fff', al = 'left') => {
  c.font = f;
  c.fillStyle = col;
  c.textAlign = al;
  c.fillText(t, x, y);
};

async function give(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f] });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  return true;
}

export {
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
};

// Gives up on a request after this many milliseconds. Older iPhones have no AbortSignal.timeout.
export function timeLimit(ms) {
  const stopper = new AbortController();
  setTimeout(() => stopper.abort(), ms);
  return stopper.signal;
}
