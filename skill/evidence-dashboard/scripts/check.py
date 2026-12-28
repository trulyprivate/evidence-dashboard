#!/usr/bin/env python3
"""Quality gate for a dashboard HTML file or URL.

Screenshots light, dark, mobile and reduced-motion views and reports:
console and page errors, requests that would break offline, horizontal overflow
on mobile, tooltip triggers that a keyboard cannot reach, unnamed controls,
text contrast (sampled, including inherited opacity), dark-mode support,
animations still running under reduced motion, whether tapping a definition on a phone
shows it, and the page's own
window.__dashboardChecks() results if it defines them.

Usage:
  python check.py dashboard.html [--out DIR] [--wait MS] [--hash "#/route"]
Needs: python3 -m pip install playwright && python3 -m playwright install chromium   (Windows: py instead of python3)
Exit code 1 if any FAIL.
"""
import argparse
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sys.exit("Playwright is missing: python3 -m pip install playwright, then python3 -m playwright install chromium (Windows: py instead of python3)")

PROBE = r"""
() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => { const a = t[3] + b[3] * (1 - t[3]); if (!a) return [0, 0, 0, 0];
    return [0, 1, 2].map(i => (t[i] * t[3] + b[i] * b[3] * (1 - t[3])) / a).concat(a); };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const desc = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
    (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
  const visible = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const FOCUSABLE = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';

  // Contrast sample
  const seen = new Set(), fails = []; let sampled = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode() && sampled < 800) {
    const t = walker.currentNode; if (!t.textContent.trim()) continue;
    const el = t.parentElement; if (!el || seen.has(el) || !visible(el)) continue;
    if (el.closest('script,style,[hidden],[aria-hidden="true"],[disabled],[aria-disabled="true"]')) continue; // WCAG exempts inactive controls
    seen.add(el); sampled++;
    const cs = getComputedStyle(el);
    let op = 1; for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
    const layers = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] >= 1) break; }
    let bg = [255, 255, 255, 1]; for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    const fg0 = rgba(cs.color); const fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * op], bg);
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    const r = ratio(fg, bg);
    if (r < need) fails.push({ el: desc(el), text: t.textContent.trim().slice(0, 50), ratio: +r.toFixed(2), need, size,
      fg: fg.slice(0, 3).map(Math.round), bg: bg.slice(0, 3).map(Math.round), opacity: +op.toFixed(2) });
  }

  // Tooltip-like triggers that a keyboard cannot reach
  const triggers = { cursorHelp: 0, cursorHelpUnreachable: 0, title: 0, titleUnreachable: 0, dataTip: 0, dataTipUnreachable: 0, samples: [] };
  const reachable = el => !!(el.closest(FOCUSABLE) || el.querySelector(FOCUSABLE));
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const help = getComputedStyle(el).cursor === 'help' && !(el.parentElement && getComputedStyle(el.parentElement).cursor === 'help');
    const kinds = [];
    if (help) kinds.push('cursorHelp');
    if (el.hasAttribute('title') && !el.matches('svg title')) kinds.push('title');
    if (el.hasAttribute('data-tip')) kinds.push('dataTip');
    for (const k of kinds) { triggers[k]++; if (!reachable(el)) { triggers[k + 'Unreachable']++; if (triggers.samples.length < 8) triggers.samples.push(k + ': ' + desc(el) + ' "' + el.textContent.trim().slice(0, 30) + '"'); } }
  }

  // Controls without an accessible name, images without alt
  const unnamed = [];
  for (const el of document.querySelectorAll('button,a[href],[role=button],input:not([type=hidden]),select,textarea')) {
    if (!visible(el)) continue;
    const lbl = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
    const name = (el.getAttribute('aria-label') || '').trim() || (el.getAttribute('aria-labelledby') ? 'x' : '') ||
      el.textContent.trim() || (el.getAttribute('title') || '').trim() || (el.querySelector('img[alt]') ? 'img' : '') ||
      (lbl ? lbl.textContent.trim() : '') || (el.closest('label') ? el.closest('label').textContent.trim() : '');
    if (!name) unnamed.push(desc(el));
  }
  const noAlt = [...document.querySelectorAll('img:not([alt])')].map(desc);

  const fonts = [...new Set([...document.querySelectorAll('body *')].slice(0, 2000).map(e => getComputedStyle(e).fontFamily.split(',')[0].trim()))].slice(0, 8);
  return { sampled, fails, triggers, unnamed, noAlt, fonts,
    bodyBg: getComputedStyle(document.body).backgroundColor, colorScheme: getComputedStyle(document.documentElement).colorScheme };
}
"""

OVERFLOW = r"""
() => {
  const W = document.documentElement.clientWidth, items = [];
  if (document.documentElement.scrollWidth <= W + 1) return { overflow: false, items };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(); if (!(r.right > W + 1 && r.width > 0)) continue;
    let p = el.parentElement, clipped = false;
    while (p) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') { clipped = true; break; } p = p.parentElement; }
    if (!clipped) items.push(el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/)[0] : '') + ' right=' + Math.round(r.right));
    if (items.length >= 10) break;
  }
  return { overflow: true, scrollWidth: document.documentElement.scrollWidth, width: W, items };
}
"""


SETTLE = "() => { for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { a.cancel(); } } }"


def target_url(t, hash_):
    if "://" in t:
        url = t
    else:
        p = Path(t).resolve()
        if not p.exists():
            sys.exit(f"Not found: {p}")
        url = p.as_uri()
    return url + (hash_ or "")


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("target")
    ap.add_argument("--out", default="dashboard-check")
    ap.add_argument("--wait", type=int, default=3000, help="ms to wait after load before measuring")
    ap.add_argument("--hash", default="", help='route to open, e.g. "#/ledger"')
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    url = target_url(a.target, a.hash)
    results, findings = {}, []

    def add(level, msg):
        findings.append((level, msg))

    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch()
        except Exception as e:  # noqa: BLE001
            sys.exit(f"Could not start Chromium ({e}). Run: python3 -m playwright install chromium (Windows: py instead of python3)")

        # 1. Desktop light: errors, requests, probe
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light")
        page = ctx.new_page()
        errors, requests, failed = [], [], []
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url))
        page.on("requestfailed", lambda r: failed.append(f"{r.url} ({r.failure})"))
        page.goto(url, wait_until="load")
        page.wait_for_timeout(a.wait)
        page.screenshot(path=str(out / "desktop-light.png"), full_page=True)
        page.evaluate(SETTLE)  # measure finished states, not text caught mid-fade
        probe = page.evaluate(PROBE)
        has_checks = page.evaluate("typeof window.__dashboardChecks === 'function'")
        self_checks = page.evaluate("window.__dashboardChecks()") if has_checks else None
        ctx.close()

        # 2. Desktop dark
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        page = ctx.new_page(); page.goto(url, wait_until="load"); page.wait_for_timeout(a.wait)
        page.screenshot(path=str(out / "desktop-dark.png"), full_page=True)
        page.evaluate(SETTLE)
        dark_probe = page.evaluate(PROBE)
        ctx.close()

        # 3. Mobile
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, color_scheme="light", has_touch=True, is_mobile=True)
        page = ctx.new_page(); page.goto(url, wait_until="load"); page.wait_for_timeout(a.wait)
        page.screenshot(path=str(out / "mobile.png"), full_page=True)
        overflow = page.evaluate(OVERFLOW)
        # Tap a definition the way a phone user would: does an explanation appear?
        tap = {"tested": False}
        trig = page.locator("[data-tip]:visible, [aria-describedby]:visible, .cursor-help:visible, [class*='cursor-help']:visible").first  # skip terms on hidden pages or tabs
        if trig.count():
            try:
                trig.scroll_into_view_if_needed(timeout=2000); page.wait_for_timeout(200)
                trig.tap(timeout=2000); page.wait_for_timeout(400)
                tap = {"tested": True, "shown": page.evaluate(
                    "!![...document.querySelectorAll('[role=tooltip]')].find(t => !t.hidden && t.getBoundingClientRect().width > 0 && getComputedStyle(t).visibility !== 'hidden')")}
                page.screenshot(path=str(out / "mobile-tap.png"))
            except Exception as e:  # noqa: BLE001
                tap = {"tested": False, "error": str(e)[:120]}
        ctx.close()

        # 4. Reduced motion
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        page = ctx.new_page(); page.goto(url, wait_until="load"); page.wait_for_timeout(a.wait)
        running = page.evaluate("document.getAnimations().filter(x => x.playState === 'running').length")
        page.screenshot(path=str(out / "reduced-motion.png"), full_page=False)
        ctx.close()
        browser.close()

    # ---------- judge ----------
    if errors:
        add("FAIL", f"{len(errors)} console/page error(s): " + "; ".join(errors[:5]))
    else:
        add("PASS", "No console or page errors")

    ext = sorted({urlparse(u).netloc for u in requests if urlparse(u).scheme in ("http", "https")})
    if url.startswith("file:") and ext:
        add("WARN", "Loads from the network, so it will degrade offline: " + ", ".join(ext))
    elif url.startswith("file:"):
        add("PASS", "No network requests: works offline")
    if failed:
        add("FAIL", f"{len(failed)} failed request(s): " + "; ".join(failed[:5]))

    if overflow["overflow"]:
        add("FAIL", f"Horizontal page scroll at 390 px (scrollWidth {overflow['scrollWidth']}): " + ", ".join(overflow["items"][:5]))
    else:
        add("PASS", "No horizontal page scroll at 390 px")

    if tap.get("tested"):
        add("PASS" if tap["shown"] else "FAIL", "Tapping a definition on a phone " + ("shows it" if tap["shown"] else "shows nothing (explanations are not available on touch)"))
    else:
        if tap.get("error"):
            add("WARN", f"Could not test tapping a definition ({tap['error']})")
        else:
            add("PASS", "No explanation terms on this page, so there is nothing to tap")

    t = probe["triggers"]
    unreachable = t["cursorHelpUnreachable"] + t["titleUnreachable"] + t["dataTipUnreachable"]
    if unreachable:
        add("FAIL", f"{unreachable} tooltip-like trigger(s) not reachable by keyboard or touch "
            f"(cursor:help {t['cursorHelpUnreachable']}/{t['cursorHelp']}, title {t['titleUnreachable']}/{t['title']}, "
            f"data-tip {t['dataTipUnreachable']}/{t['dataTip']}). e.g. " + "; ".join(t["samples"][:4]))
    else:
        add("PASS", f"Tooltip triggers reachable (cursor:help {t['cursorHelp']}, title {t['title']}, data-tip {t['dataTip']})")

    if probe["unnamed"]:
        add("FAIL", f"{len(probe['unnamed'])} control(s) without an accessible name: " + ", ".join(probe["unnamed"][:6]))
    if probe["noAlt"]:
        add("FAIL", f"{len(probe['noAlt'])} image(s) without alt")

    for label, pr in (("light", probe), ("dark", dark_probe)):
        f = pr["fails"]
        if f:
            worst = sorted(f, key=lambda x: x["ratio"])[:5]
            add("FAIL" if len(f) > 3 else "WARN", f"Contrast ({label}): {len(f)} of {pr['sampled']} sampled text elements below AA. Worst: " +
                "; ".join(f'"{w["text"]}" {w["ratio"]}:1 (needs {w["need"]}, opacity {w["opacity"]})' for w in worst))
        else:
            add("PASS", f"Contrast ({label}): all {pr['sampled']} sampled text elements meet AA")

    if probe["bodyBg"] == dark_probe["bodyBg"]:
        add("WARN", "No dark mode: the page looks the same under prefers-color-scheme: dark")
    else:
        add("PASS", "Has a dark mode")

    if running:
        add("WARN", f"{running} animation(s) still running with prefers-reduced-motion: reduce")
    else:
        add("PASS", "No running animations under reduced motion")

    if self_checks is None:
        add("WARN", "No window.__dashboardChecks(): the page cannot test its own invariants")
    else:
        bad = [c for c in self_checks if c.get("ok") is False]
        for c in self_checks:
            add("FAIL" if c.get("ok") is False else "PASS" if c.get("ok") else "WARN", f"Self-check: {c.get('name')} ({c.get('detail', '')})")
        if not bad:
            add("PASS", f"All {len(self_checks)} self-checks pass")

    size = Path(a.target).stat().st_size if "://" not in a.target else None
    lines = [f"# Dashboard check: {a.target}", "",
             f"Opened `{url}`; measured {a.wait} ms after load. Fonts seen: {', '.join(probe['fonts'])}.",
             f"File size: {size/1024:.0f} KB." if size else "", "",
             "| Result | Finding |", "|---|---|"]
    order = {"FAIL": 0, "WARN": 1, "PASS": 2}
    for lvl, msg in sorted(findings, key=lambda x: order[x[0]]):
        lines.append(f"| {lvl} | {msg.replace('|', '/')} |")
    lines += ["", "Screenshots: desktop-light.png, desktop-dark.png, mobile.png, mobile-tap.png, reduced-motion.png. Look at each one; the numbers above do not replace looking.",
              "", "Limits: contrast ignores background images and gradients; tooltip reachability is inferred from cursor:help, title and data-tip."]
    (out / "report.md").write_text("\n".join(lines), encoding="utf-8")
    (out / "raw.json").write_text(json.dumps({"probe": probe, "dark": dark_probe, "overflow": overflow,
                                              "errors": errors, "requests": requests, "failed": failed,
                                              "self_checks": self_checks, "running_animations_reduced": running, "tap": tap}, indent=2), encoding="utf-8")
    counts = {k: sum(1 for l, _ in findings if l == k) for k in order}
    print("\n".join(lines))
    print(f"\n{counts['FAIL']} fail, {counts['WARN']} warn, {counts['PASS']} pass. Report: {out / 'report.md'}")
    sys.exit(1 if counts["FAIL"] else 0)


if __name__ == "__main__":
    main()
