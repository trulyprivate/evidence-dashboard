# Visual system

## House style: blueprint (the default)
`assets/house-style.css` and `assets/fonts.css` give a blueprint look: pale blueprint paper, one deep ink (`oklch(42% .28 263)`), hairline grid borders, square corners, a solid ink block as the one bold element, DM Serif Display for titles, Inter for text, JetBrains Mono for identifiers and labels, and writer colours from the source flow sheet's key. Use it for every dashboard unless the brief asks for a different identity.

Rules when using it:
- Text colours come from tokens: `--foreground`, `--ink-soft` for secondary text, `--node-*-ink` for writer names. Never fade text with opacity.
- Writer colours (`--node-*`) are for dots, borders and row flashes; their `-ink` shades are for text.
- The solid block and solid buttons use `--block` / `--on-block`, so they stay blue in dark mode instead of turning pale.
- Keep `.ed-label` (tracked uppercase) for section labels and table headers only.

## When the brief asks for a different identity: derive, do not default
1. Collect the artefact the audience already trusts (a flow sheet, a form, a rule book, a ledger) and note its materials, colour key, numbering and words.
2. Pick the **paper** (surface) and the **ink** (text and primary) from that world. One ink is enough; a second hue only if the artefact has one.
3. Assign **writer colours** from the artefact's own key where it has one. Writers are not status: keep `--writer-*` separate from `--ok / --warn / --bad`. A colour taken from a diagram key is often too light to read as text: either darken it until it reaches 4.5:1 on the paper, or use it only for dots and borders with the writer's name in ink.
4. Choose the **one bold thing** (a solid ink block, a big numeral, the live table) and keep everything else quiet.
5. Write it as tokens before any component.

Review the plan against the brief: if the same palette would come out for any dashboard, it is a default. Change it and say why.

## Token skeleton (light and dark)
```css
:root {
  color-scheme: light;
  --paper: …; --paper-raised: …; --ink: …; --ink-soft: …; --rule: …;   /* surfaces, text, hairlines */
  --primary: …; --on-primary: …;
  --ok: …; --warn: …; --bad: …;                                          /* status only */
  --writer-a: …; --writer-b: …; --writer-c: …; --writer-d: …;            /* provenance only */
  --font-display: …; --font-body: …; --font-code: …;
  --radius: …;
}
@media (prefers-color-scheme: dark) {
  :root { color-scheme: dark; --paper: …; /* every token above gets a dark value */ }
}
```
Every text colour and the surface behind it come from tokens, so dark mode is a token swap. Secondary text is a token (`--ink-soft`), never the ink at reduced opacity: opacity stacks with parent opacity and with translucent surfaces, and that is how large amounts of text end up below AA. Check body text at 4.5:1 and large text and UI strokes at 3:1 in both modes (`scripts/check.py` samples this).

## Worked palette 1: blueprint (the house style)
Source: an engineering flow sheet with a colour key.
- Paper `oklch(97% .015 240)`, ink `oklch(42% .28 263)`, rule = ink at 45 % alpha, radius 0.
- Writers from the sheet's key: rule `oklch(55% .2 263)`, AI `oklch(60% .2 350)`, policy `oklch(60% .14 156)`, store `oklch(55% .03 260)`, external `oklch(68% .13 70)`.
- Bold thing: a solid ink block naming the ledger's promises.
- Dark mode (added in the house style): night paper `oklch(21% .05 263)`, pale ink `oklch(91% .04 235)`, block `oklch(48% .22 263)`.

## Worked palette 2: ledger paper (an alternative identity)
Source: a bookkeeper's ruled ledger: pale green-grey paper, blue-black ink, red ink for exceptions, a red double margin rule.
- Light: paper `#EEF2EA`, raised `#F7F9F4`, ink `#1E2A3A`, rule `#B9C7B4`, exception red `#B3261E`.
- Dark: paper `#141A16`, raised `#1C241E`, ink `#E4EADF`, rule `#3A4A3E`, exception red `#F2827A`.
- Writers: state `#2F5D8A`, client `#7A4E9C`, model `#B26B00`, review `#2E7D4F` (lighter in dark mode).
- Bold thing: the red margin rule running down the live table, with exceptions written "in red ink".

## Type
- Two families at most: a text serif or sans for prose and headings, a mono only for identifiers and code. Numbers use `font-variant-numeric: tabular-nums` in the body face.
- Sentence case everywhere. No tracked all-caps eyebrows on every block.
- Line length under 80 characters for prose; tables may be wide but scroll inside their card.
- In an offline file use system stacks, e.g. serif `Charter, "Bitstream Charter", "Sitka Text", Cambria, serif`; sans `system-ui, "Segoe UI", Roboto, sans-serif`; mono `ui-monospace, "Cascadia Mono", Consolas, monospace`.

## Structure is information
Borders, numbering and labels must encode something. Number the guarantees because they are a list of promises; do not number sections that are not a sequence. One border radius per level of hierarchy, not one for everything.

## Motion
- Allowed: a new row entering, a changed value, the active writer, a revealed panel. One orchestrated moment beats many.
- Not allowed: ambient pulses, scanning shimmers and fade-up on every section.
- Always: `@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }`, and no auto-play in that mode.

## Quality floor
Responsive to 390 px (side navigation becomes a top strip; wide tables scroll in place), visible keyboard focus, tooltips on hover, focus and tap, light and dark, no colour-only meaning, no horizontal page scroll.
