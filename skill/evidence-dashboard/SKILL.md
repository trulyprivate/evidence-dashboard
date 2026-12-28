---
name: evidence-dashboard
description: Use when building, reviewing or taking apart an explainer or review dashboard (ledger, audit, pipeline, eval, review queue or rules comparison), a single-file HTML demo for stakeholders, or when someone asks to dissect a dashboard they admired. Every number is traceable, every term is explained in plain words, and state is derived from an ordered record of events.
---

# Evidence dashboards

An evidence dashboard makes one claim about a system and then proves it on screen: the reader watches records change, can ask any cell "what does this mean and who wrote it", and can see a check that would fail if something were lost. The reference build is the example order ledger in `assets/starter.html`; `references/design-notes.md` explains why it is laid out that way.

Read this file, then the reference files the task needs. Do not skip step 1: most weak dashboards fail on the brief, not the code.

## Workflow

### 1. Brief: one claim, one audience, one record
Write these down before any layout. Ask the person only for what you cannot infer.

- **The claim** in one sentence a non-engineer accepts or rejects ("Every order is accounted for, from intake to payment").
- **The audience** and what they already know (operators read status names; executives read outcomes).
- **The record**: the thing with one row each (order, finding, client, rule pair) and the **events** that change it.
- **The writers**: which systems or people write events. Each gets one colour for the whole page.
- **The invariant**: an equation that proves nothing is lost ("received = delivered + held"), computed from two independent sources.
- **The source artefact**: the diagram, sheet or spec the audience already trusts. Its colour key, vocabulary and numbering become the page's.

### 2. Story plan
Use this order unless the brief argues otherwise. Each section answers one question.

1. Claim (headline, one paragraph, two actions).
2. System map: writers → the record → why it matters. "Why" items are buttons that reveal *how* (mechanism + table/field names).
3. Live proof: the record table filling up from the event log, with play, pause, step and replay.
4. Guarantees: numbered only because they are a list of promises; each pairs a promise with its mechanism.
5. Reference: specs or notes, embedded so the file works offline.

Sketch it as an ASCII wireframe in your plan. Check it against the claim: cut any section that does not help prove it.

### 3. Data model (before visuals)
See `references/patterns.md` for code.

- State is a **fold over events**: `rows = events.slice(0, n).reduce(apply, [])`. Never store status separately from history; then "status and story always agree" is true by construction.
- Every status maps to **exactly one bucket**. An unmapped status is shown as an error, not hidden.
- Every cell carries **provenance**: who wrote it (writer colour), from which rule or source and version, whether a person set it (lock), and when.
- Fixtures are a **scenario matrix**: one row per property you want to prove (happy path, protect human work, guardrail, duplicate, missing data then corrected, cancel, failure escalated). Give each row a one-line "what this row shows". Fixtures are synthetic and say so on screen.
- The invariant is computed **independently** (a manifest vs the ledger), never as a complement of itself.

### 4. Visual system
Use the **house style** by default: a blueprint look, in `assets/house-style.css` (tokens, light and dark, `ed-*` components) and `assets/fonts.css` (DM Serif Display, Inter and JetBrains Mono, embedded). It is the default look; do not swap it for a palette of your own. Derive a new palette from the source artefact only when the brief asks for a different identity (`references/visual-system.md`). Spend boldness in one place. Motion exists only to show what changed (new row, changed cell, active writer) and is switched off under `prefers-reduced-motion`. Light and dark both work.

### 5. Build
- No framework needed for a demo: copy `assets/starter-src.html` together with `assets/house-style.css`, `assets/fonts.css`, `assets/flow.js` and `assets/flow.css` into one folder (the template links them) (an example pizza order ledger in the house style: sidebar, header, system map, live replay table, five guarantees, executive table, open items, embedded notes). Replace the content in its `CONFIG` object, including `terms` (what one record is called); the engine and layout read it. Then run `python3 scripts/pack.py starter-src.html out.html` (`py` on Windows) to inline the house style and fonts into one offline file. `assets/starter.html` is the packed result, ready to open.
- Sections the brief does not need can be removed from `renderPage()`; keep the order of the story plan.
- When the system is a pipeline of steps or gates, show it as an animated flow (next section), not a static picture.
- For an app (Vue, React), port the patterns; `references/vue-notes.md` has Vue 3 versions.
- Write copy with `references/copy.md`: a plain-language definition for every column, status and event, shown on hover, keyboard focus and tap.
- Expose `window.__dashboardChecks()` returning `[{name, ok, detail}]` so the checker can test the page's own invariants.

### Animated process flow
`assets/flow.js` draws `CONFIG.flow` as a diagram that plays: press Run and a packet travels gate to gate, the camera follows it, each gate stamps its decision and types out its checks, and the context object builds up beside the step list. The template shows it at `#/flow`.

- **Boxes** (`nodes`) have fixed positions on `canvas`; lay the main path left to right, then wrap back. **Lines** are `main`, `exit` (reject, hold) and `trace` (audit).
- **Runs** are sample records, one step per gate: `at`, `decision` (a few capitals), `tone` (`pass`, `exit`, `flag`, `info`), `title`, `detail`, optional `checks` and `ctx`. Cover the happy path, an early exit and a hand-off to a person, grouped in `useCases`.
- **`enrich`** (optional) animates one model step: free text is read and each fact keeps a pointer to its source. Remove it if no step reads free text.
- Take gates, decisions and order from the audience's own flow sheet. Sample runs are synthetic and say so.
- **`ctx` builds the JSON panel.** Give each step the keys its gate writes. On a wide screen the panel sits to the right of the diagram, each new line appearing and highlighted as the gate decides, tagged with the gate that wrote it.
- **`layers`** (optional) adds a second tab, the same system as stacked planes with tagged parts (on the diagram, confirmed, proposed, open). Link to it with `#/flow?view=architecture`. Remove it if there is no layered view to show.
- No flow needed: delete `CONFIG.flow`; the link disappears.

### 6. Verify
Run `python3 scripts/check.py <file.html>` (Playwright; on Windows use `py` for `python3`). It screenshots light, dark, mobile and reduced-motion, taps a definition the way a phone user would, lists console errors and network requests that would break offline, finds horizontal overflow on mobile, checks tooltip triggers are focusable, samples text contrast, and runs `__dashboardChecks()`. Run it once per page: add `--hash "#/flow"` for the flow (in Git Bash, prefix `MSYS_NO_PATHCONV=1` or the route is rewritten into a file path). The checker cannot press Run, so play each use case yourself. Look at every screenshot yourself, fix, re-run. Then remove one decoration.

If Playwright is not available where you are running, say that the check was not run; do not report the dashboard as verified.

To learn from someone else's built dashboard, run `python3 scripts/dissect.py <file.html>` first: it reports framework, tokens, component classes, routes, embedded data, offline risks and accessibility signals, so you read structure before code.

## Non-negotiables
- Explanations reachable by mouse, keyboard and touch. A hover-only tooltip fails this.
- Works from a double-clicked file: no CDN fonts or images in a shareable demo (use system stacks or embed), hash routing if there are pages.
- Identifiers never wrap mid-token (`white-space: nowrap` on IDs and codes).
- Status codes are paired with a human label.
- Honesty labels: synthetic data, model-scored or unreviewed values say so where they appear, not only in a footnote. A model judgment is never styled like a verified fact.
- Before sharing a single-file export, scrub embedded notes for personal names, local paths and anything confidential: everything embedded travels with the file.

## Keep the house style intact
The house style deliberately uses tracked uppercase labels, an italic accent in the headline, arrows on the main button and square hairline cards. Keep them in house-style dashboards and do not add other decoration on top. Outside the house style they read as template tells. What the house style changes from the original is listed at the top of `house-style.css`: text colours that pass contrast instead of opacity fades, text-safe writer colours, a dark mode, a CSS grid instead of a background photo, reduced motion for every animation.

## Files
- `references/design-notes.md`: why the layout works, what to keep, what to avoid.
- `references/patterns.md`: replay fold, provenance chip, accessible tooltip, invariant footer, scenario matrix, offline single file.
- `references/visual-system.md`: the house style, when to derive a different one, type and motion rules.
- `references/copy.md`: writing the dictionaries and labels.
- `references/prompts.md`: prompts for brief, build, critique, copy, fixtures, dissection, and a Claude Code handoff.
- `references/vue-notes.md`: the patterns in Vue 3.
- `assets/house-style.css`, `assets/fonts.css`, `assets/fonts/`: the house style, embedded fonts and their SIL Open Font Licences.
- `assets/starter-src.html`: the editable template; `assets/starter.html`: the same, packed into one offline file.
- `assets/flow.js`, `assets/flow.css`: the animated process flow.
- `scripts/check.py`: quality gate (needs `python3 -m pip install playwright` and `python3 -m playwright install chromium`; `py` instead of `python3` on Windows).
- `scripts/dissect.py`: teardown of a built dashboard. `scripts/pack.py`: inlines local CSS, JS, images and fonts into one file.
