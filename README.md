# Raj Mode

A small gym log for your phone. Log sets, food and body weight, and turn a workout into a picture for your
story.

Open it: https://raj13-git.github.io/gym-card/

- No account. Works offline after the first open.
- What you enter stays in your phone's browser storage. Nothing is uploaded.
- Save a backup file from Settings now and then. If you lose the phone, the backup is the only copy.
- iPhone: open it in Safari, tap Share, then Add to Home Screen, and use it from there.
- Android: open it in Chrome, tap the menu, then Add to Home screen.

The app was first called Gym card, so the address and some names in the code still say gym-card. Changing them
would cut people off from their saved data.

1RM numbers are estimates (weight x (1 + reps / 30)). This is a log, not medical or training advice.

## Form check

The camera picture and videos are read on the phone. Nothing is uploaded or kept. The tracker is Google's [MediaPipe](https://developers.google.com/edge/mediapipe) (Apache 2.0, licence in `vendor/mediapipe-1.5.0/`), about 20 MB, downloaded once when form check is first used. It normally sends usage numbers to Google. The security rule in `index.html` blocks that.

## Food photos

Off until someone enters their own Gemini key in Settings. The key is kept in that browser only and is left out of backups. Each photo is made smaller, loses its place and time data, and goes to `generativelanguage.googleapis.com` with `store: false`. Never put a key in this repo.

## Files

| Path | What |
| --- | --- |
| `index.html` | All the screens |
| `css/style.css` | The look |
| `js/app.js` | Log, cards, food, weight, history, settings |
| `js/exercises.js` | Exercises, muscles and starter plans |
| `js/food-photo.js` | Food photos, read by Google Gemini |
| `js/form-check.js` | Form check screen |
| `js/form-analysis.js` | Turns joints into angles, reps and results |
| `js/form-demo.js` | The moving figure that shows each exercise |
| `js/library.js`, `js/guides.js` | Exercises screen, its steps and drawings |
| `pictures/` | Exercise drawings by Everkinetic, CC BY-SA 4.0 |
| `js/workouts.js` | Sums: 1RM, warm-ups, records, streak, month, CSV |
| `js/helpers.js` | Small tools shared by every screen |
| `js/news.js` | Version number and What's new |
| `sw.js` | Offline copy and updates |
| `icons/`, `vendor/` | App icons, the form check tracker |

On every release: add the version at the top of `js/news.js` and raise the number in `CACHE` in `sw.js`.
