# Prompt library

Copy, fill the brackets, send. With the skill installed, starting a prompt with "Using the evidence-dashboard skill" makes it load reliably.

## 1. Brief (start every dashboard here)
```
Using the evidence-dashboard skill, help me write the brief for a dashboard. Ask me only for what you cannot infer.
<audience>[who reads it, what they already know]</audience>
<claim>[the one sentence it must prove]</claim>
<record>[what one row is]</record>
<events>[what changes a row, and which system or person writes each change]</events>
<invariant>[the equation that proves nothing is lost, and the independent source for it]</invariant>
<source_artefact>[the diagram, sheet or document the audience trusts; attach it]</source_artefact>
Return: the brief, an ASCII wireframe of the story plan, and the scenario matrix of synthetic rows (one property per row).
```

## 2. Build
```
Using the evidence-dashboard skill and the brief above, build the dashboard in the house style, starting from assets/starter-src.html, and pack it into one offline HTML file with scripts/pack.py.
First show me the story plan and which template sections you keep, rename or drop. Then replace the CONFIG content and build.
Fill the four dictionaries (columns, statuses, events, writers) and implement window.__dashboardChecks for the invariant.
Run scripts/check.py, look at every screenshot, fix what it finds, and tell me what you removed in the last pass.
```

## 3. Critique an existing dashboard
```
Using the evidence-dashboard skill, critique this dashboard [attach file or screenshots].
Run scripts/check.py if you have the file. Rank the top five problems by how much they weaken the claim, then the top five by accessibility. For each, give the fix in one or two sentences. Separate what you measured from what you judged.
```

## 4. Copy pass
```
Using the evidence-dashboard skill's copy rules, rewrite every column definition, status meaning, event meaning and writer description in this file for [audience]. One sentence each, plain words, say what happens next for every non-final status. Keep codes visible but secondary. Show a before/after table, then apply.
```

## 5. Fixture design
```
For this record and these events, design the synthetic scenario matrix: one row per property the dashboard must prove, including a human decision that survives a later automated change, a hard stop, a duplicate, missing data later corrected, an early exit, a failure that escalates, and a correct exclusion. Give each row the event sequence and a one-sentence "what this row shows". Fictional names only.
```

## 6. Learn from someone else's dashboard
```
Using the evidence-dashboard skill, dissect [file]. Run scripts/dissect.py first, then read only the parts it points to. Report: information architecture, data model, provenance encoding, visual tokens, motion, offline behaviour, accessibility, and what to keep vs fix. Do not copy its content or branding.
```

## 7. Claude Code handoff (for an app repo)
```
Use the evidence-dashboard skill (.claude/skills/evidence-dashboard). In this repo, add [view name] to the existing dashboard.
Port these patterns using the repo's own framework and styling: state derived from an ordered event list, one colour per writer reused in legend/chip/row/feed, accessible definitions for every column and status (hover, focus, tap), an invariant footer computed against an independent list, honesty labels on model-produced rows.
Tracked fixtures must be synthetic. Do not change data files or pipelines. Show me the component plan before writing code, then run the repo's tests.
```

## 8. Project instructions snippet
Paste into a Claude project's instructions to make every dashboard in that project follow the approach:
```
When building or reviewing any dashboard in this project, use the evidence-dashboard skill. Every claimed number must be traceable to its source, every column and status needs a plain-language definition reachable by keyboard and touch, model-produced values are labelled as model judgments on the row, and shareable demos are single offline HTML files with synthetic data only.
```
