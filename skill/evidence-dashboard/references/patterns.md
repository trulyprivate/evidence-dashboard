# Patterns

Framework-free JavaScript. `assets/starter.html` implements all of them together; `vue-notes.md` has Vue 3 versions.

## 1. State as a fold over events

```js
// One event per change. Events are the only source of truth.
const EVENTS = [
  { id: 'R-01', writer: 'model', type: 'note.read', status: 'proposed', note: 'Door code found in the note' },
  { id: 'R-01', writer: 'review', type: 'note.confirmed', status: 'verified', note: 'Driver confirmed the code', locked: true },
];

function apply(rows, ev, step) {
  const prev = rows.find(r => r.id === ev.id);
  const next = {
    ...prev,                       // carry forward what this event does not change
    ...pick(ev, ['status', 'value', 'rule', 'locked']),
    id: ev.id,
    writer: ev.writer,             // last writer, for the colour chip and the flash
    lastType: ev.type, note: ev.note,
    seq: (prev?.seq ?? 0) + 1,     // events recorded for this row
    at: step, first: prev?.first ?? step,
    fresh: step,                   // which step touched it, to drive the animation
  };
  return prev ? rows.map(r => (r.id === ev.id ? next : r)) : [...rows, next];
}
const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

const rowsAt = n => EVENTS.slice(0, n).reduce((rows, ev, i) => apply(rows, ev, i + 1), []);
```

Rules: never mutate; never store status outside the fold; a locked field ignores later non-human writes (handle it in `apply`, then emit a conflict event so the story shows it).

## 2. Replay controls
Play/pause, step back, step forward, replay from zero, and a range scrubber. Do not auto-play when `prefers-reduced-motion: reduce`; start paused at the last step so the full table is visible. Announce the current event in an `aria-live="polite"` region (one line, not the whole row).

## 3. Buckets and an invariant that can fail
```js
const BUCKET = { proposed: 'open', model_judgment: 'open', verified: 'closed', rejected: 'closed' };
const MANIFEST = ['R-01', 'R-02', 'R-03'];   // independent list: what should exist

function checks(rows) {
  const unmapped = rows.filter(r => !(r.status in BUCKET));
  const open = rows.filter(r => BUCKET[r.status] === 'open').length;
  const closed = rows.filter(r => BUCKET[r.status] === 'closed').length;
  const missing = MANIFEST.filter(id => !rows.some(r => r.id === id));
  const extra = rows.filter(r => !MANIFEST.includes(r.id));
  return [
    { name: 'Every status has a bucket', ok: unmapped.length === 0, detail: unmapped.map(r => r.status).join(', ') },
    { name: 'Rows = open + closed', ok: rows.length === open + closed, detail: `${rows.length} = ${open} + ${closed}` },
    { name: 'Nothing unaccounted (vs manifest)', ok: missing.length === 0 && extra.length === 0, detail: `missing ${missing.length}, extra ${extra.length}` },
  ];
}
window.__dashboardChecks = () => checks(rowsAt(EVENTS.length));
```
During replay the manifest check is expected to show "missing" until the last step: show it as "pending", not as failure, and only fail at the end.

## 4. Provenance on every cell
One colour token per writer, defined once and used for: legend chip, row flash, last-writer chip, feed line, and the left edge of a model-judgment row. Add: lock icon for human-set values, source column (rule id + version, or document and line), event count, first and last time. Never rely on colour alone: the chip also carries the writer's name.

## 5. Accessible definitions (tooltip done right)
```html
<button type="button" class="tip" aria-describedby="tip" data-tip="Every status is either open or closed.">Bucket</button>
<div id="tip" role="tooltip" hidden></div>
```
```js
const tip = document.getElementById('tip');
function show(el) { tip.textContent = el.dataset.tip; tip.hidden = false; place(tip, el); }
function hide() { tip.hidden = true; }
document.addEventListener('pointerover', e => { const t = e.target.closest('.tip'); if (t) show(t); });
document.addEventListener('pointerout',  e => { if (e.target.closest('.tip')) hide(); });
document.addEventListener('focusin',     e => { const t = e.target.closest('.tip'); t ? show(t) : hide(); });
document.addEventListener('click',       e => { const t = e.target.closest('.tip'); t ? show(t) : hide(); }); // tap
document.addEventListener('keydown',     e => { if (e.key === 'Escape') hide(); });
```
Do not make a tap toggle: on touch, focus fires before click, so a toggle opens and closes in one tap (testing catches this). Close on a tap elsewhere, Escape or blur. Do not close on scroll: focusing a term inside a scrolling table scrolls it into view, which would close it at once; reposition instead and close only when the term leaves the screen. For the same reason, the click that ends a tap can land beside the term; ignore an outside click within about 400 ms of opening. Place it below the trigger, flip above near the viewport bottom, clamp horizontally. Style triggers as text with a dotted underline, not as buttons.

## 6. Scenario matrix fixtures
List the properties the dashboard must prove, then make one synthetic row per property, with a "what this row shows" sentence. Cover at least: happy path, a human decision that must survive a later automated change, a hard stop, a duplicate, missing data later corrected, an early exit, a failure that escalates to a person, and an item that is correctly excluded. Use obviously fictional names and say "synthetic" on screen.

## 7. Claim → mechanism → evidence panel
A list of claims as buttons ("Nothing gets lost"). Selecting one fills a panel with one paragraph of mechanism and chips naming the concrete evidence (tables, fields, files). Use `aria-pressed` on the buttons.

## 8. Offline single file
- No CDN fonts: use system stacks, or embed a subset WOFF2 as a data URI.
- Images as data URIs or inline SVG; never platform-relative asset paths.
- Pages via `location.hash`; listen to `hashchange`.
- Long reference text in `<script type="text/markdown" id="doc-...">` blocks, rendered on demand. In a bundled app, wrap `fetch` to answer `/docs/<slug>.md` from an embedded map.
- Before sharing: search the file for names, emails, `C:/Users`, `/Users/`, and confidential terms.

## 9. Honesty labels
Values a model produced, unreviewed rows, and synthetic data are marked *on the row* (a pattern or edge plus a word such as "model judgment"), and a banner states it once at the top. Counts in the footer split verified from model-judged. Drive the label from the status, not from the last writer: a later model run on a reviewed row must not make it look unreviewed, and a reviewed row must not lose its label because a model touched it last.
