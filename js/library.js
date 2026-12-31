// The Exercises screen: every exercise with drawings, steps, the usual mistake and an easier start.
import { EX, MUS } from './exercises.js';
import { guideFor, pictures } from './guides.js';
import { $, count, esc, whole } from './helpers.js';
import { gearOf } from './workouts.js';

const main = (name) => EX[name].split(' ')[0];

function guide(name) {
  const g = guideFor(name), drawings = pictures(name);
  const video = 'https://www.youtube.com/results?search_query=' +
    encodeURIComponent('how to do ' + whole(name) + ' exercise');
  return (drawings.length
    ? `<div class="pics">${
      drawings.map((file, i) => `<img src="${file}" alt="${esc(name)}, position ${i + 1} of 2">`).join('')
    }</div>`
    : '') +
    (g
      ? `<ol>${g.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol><p><b>Usual mistake</b>${
        esc(g.mistake)
      }</p><p><b>Easier start</b>${esc(g.easier)}</p>`
      : '<p>There are no steps for this one yet.</p>') +
    `<button data-b="add">Add to my workout</button>${
      g?.form ? `<button class="go" data-b="live" data-form="${g.form}">Check my form live</button>` : ''
    }<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(video)}">Watch how on YouTube</a>`;
}

// actions: add(name) and live(form) say what the buttons do, missing() lists gear the gym does not have.
export function startLibrary(actions) {
  $('bmus').innerHTML = '<option value="">All</option>' + MUS.map((m) => `<option>${m}</option>`).join('');
  $('bmus').onchange = $('bfind').oninput = () => drawLibrary(actions.missing());
  $('blist').addEventListener('toggle', (event) => {
    const row = event.target;
    if (row.open && !row.querySelector('.how').innerHTML) {
      row.querySelector('.how').innerHTML = guide(row.dataset.name);
    }
  }, true);
  // no signal and not seen before: show the steps without broken pictures
  $('blist').addEventListener('error', (event) => event.target.closest('.pics')?.remove(), true);
  $('blist').addEventListener('click', (event) => {
    const muscle = event.target.closest('[data-muscle]')?.dataset.muscle;
    if (muscle) {
      $('bmus').value = muscle;
      return drawLibrary(actions.missing());
    }
    const { b, form } = event.target.dataset;
    if (b === 'add') actions.add(event.target.closest('details').dataset.name);
    if (b === 'live') actions.live(form);
  });
}

export function drawLibrary(missing) {
  const muscle = $('bmus').value, find = $('bfind').value.trim().toLowerCase();
  const names = Object.keys(EX).filter((name) =>
    (!muscle || main(name) === muscle) && name.toLowerCase().includes(find) && !missing.includes(gearOf(name))
  );
  if (!muscle && !find) {
    // start from the muscles, a list of every exercise is too long to look through
    $('bnum').textContent = 'Pick a muscle, or search.';
    $('blist').innerHTML = MUS.map((m) => [m, names.filter((name) => main(name) === m).length]).filter((
      [, n],
    ) => n)
      .map(([m, n]) => `<button class="head" data-muscle="${m}"><b>${m}</b><span>${n}</span></button>`).join(
        '',
      );
    return;
  }
  $('bnum').textContent = names.length
    ? count(names.length, 'exercise') + '.'
    : 'Nothing found. Try another word.';
  $('blist').innerHTML = names.map((name) =>
    `<details data-name="${esc(name)}"><summary>${esc(name)}<span>${main(name)}</span></summary>` +
    '<div class="how"></div></details>'
  ).join('');
}

// Opens one exercise, for the link under it in Log.
export function openExercise(name, missing) {
  $('bmus').value = '';
  $('bfind').value = name;
  drawLibrary(missing);
  const row = [...$('blist').children].find((d) => d.dataset.name === name);
  if (row) row.open = true;
}
