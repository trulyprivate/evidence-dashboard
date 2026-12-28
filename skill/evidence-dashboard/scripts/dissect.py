#!/usr/bin/env python3
"""Tear down a built dashboard HTML file (often a single-file bundle) so you can
read its structure before its code.

Reports: size breakdown, framework and libraries, fonts, design tokens (light
and dark), house component classes, keyframes and whether reduced motion
guards them, routes, embedded documents and data URIs, network and offline
risks, accessibility signals, and personal data found in embedded text.

Usage:
  python dissect.py dashboard.html [--out report.md] [--extract DIR] [--pretty FILE.js]
--extract writes decoded embedded documents to DIR.
--pretty writes a beautified copy of the inline JavaScript (needs: pip install jsbeautifier).
Standard library only, apart from --pretty.
"""
import argparse
import base64
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

TAILWIND_PREFIXES = set("""
absolute relative fixed sticky static block inline flex grid hidden table contents flow sr not group peer container
p px py pt pb pl pr ps pe m mx my mt mb ml mr ms me w h min max size inset top bottom left right start end z order
gap space divide col row basis grow shrink justify items content self place overflow overscroll truncate whitespace
break text font leading tracking line decoration underline no uppercase lowercase capitalize normal italic not-italic
antialiased subpixel tabular list indent align bg from via to border rounded outline ring shadow opacity mix blur
brightness contrast drop grayscale hue invert saturate sepia backdrop transition duration ease delay animate
transform scale rotate translate skew origin accent appearance cursor caret pointer resize scroll snap touch select
will fill stroke object aspect columns box isolate float clear visible invisible collapse dark hover focus active
disabled first last odd even sm md lg xl 2xl print motion forced cell field sub sup lining ordinal slashed
proportional diagonal stacked inline-flex inline-block inline-grid line-clamp
""".split())

FRAMEWORKS = [
    ("React", [r"DetermineComponentFrameRoot", r"react\.transitional\.element", r"react\.element", r"__reactFiber"]),
    ("Vue", [r"__VUE__", r"_createElementVNode", r"__vue_app__"]),
    ("Svelte", [r"\$\$props", r"svelte-"]),
    ("Preact", [r"__preactattr_", r"preact"]),
    ("TanStack Router", [r"routeTree", r"getParentRoute"]),
    ("React Router", [r"createBrowserRouter", r"createHashRouter", r"react-router"]),
    ("Vue Router", [r"createWebHashHistory", r"createWebHistory"]),
    ("TanStack Query", [r"QueryClient"]),
    ("Markdown (unified/remark)", [r"mdast", r"micromark", r"remark"]),
    ("Markdown (marked)", [r"marked\.parse", r"new marked"]),
    ("Recharts", [r"\brecharts\b", r"Recharts"]),
    ("Chart.js", [r"Chart\.register", r"chartjs"]),
    ("ECharts", [r"\becharts\b"]),
    ("D3", [r"d3-selection", r"d3\.select"]),
    ("lucide icons", [r"lucide"]),
    ("Vite build", [r"/\*\$vite\$", r"__vite", r"vite/modulepreload"]),
]


def human(n):
    return f"{n/1024:.0f} KB" if n < 1024 * 1024 else f"{n/1048576:.2f} MB"


def blocks(text, tag):
    return [(m.group(1), m.group(2)) for m in re.finditer(rf"<{tag}([^>]*)>(.*?)</{tag}>", text, re.S | re.I)]


def css_vars(css):
    """Custom properties per selector context, with a dark flag."""
    out = []
    for m in re.finditer(r"(@media[^{]*prefers-color-scheme\s*:\s*dark[^{]*\{)?\s*([^{}@]+)\{([^{}]*--[^{}]*)\}", css):
        sel = m.group(2).strip()[-80:]
        dark = bool(m.group(1)) or ".dark" in sel or 'theme="dark"' in sel or "theme=dark" in sel
        for name, val in re.findall(r"(--[\w-]+)\s*:\s*([^;]+)", m.group(3)):
            if name.startswith("--tw-"):
                continue
            out.append((sel, name, val.strip(), dark))
    return out


def is_tailwind_default(name):
    return bool(re.match(r"--(color-(?:black|white|\w+-\d{2,3})|spacing|text-|font-weight-|tracking-|leading-|ease-|animate-|"
                         r"container-|default-|aspect-|radius-(?:xs|sm|md|lg|xl|2xl|3xl|4xl)|blur-|shadow-|inset-shadow|drop-shadow|perspective-)", name))


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file")
    ap.add_argument("--out")
    ap.add_argument("--extract")
    ap.add_argument("--pretty")
    a = ap.parse_args()
    path = Path(a.file)
    raw = path.read_bytes()
    text = raw.decode("utf-8", errors="replace")
    R = []

    def h(t):
        R.append(f"\n## {t}\n")

    def line(t=""):
        R.append(t)

    scripts = blocks(text, "script")
    styles = blocks(text, "style")
    js = "\n".join(body for attrs, body in scripts if "json" not in attrs and "markdown" not in attrs and "src=" not in attrs)
    css = "\n".join(body for _, body in styles)
    md_blocks = [(attrs, body) for attrs, body in scripts if "markdown" in attrs]
    title = re.search(r"<title>(.*?)</title>", text, re.S)

    # ---------- size ----------
    b64 = [m.group(0) for m in re.finditer(r"[A-Za-z0-9+/]{300,}={0,2}", text)]  # short docs exist (N17, N18 specs are under 2 KB)
    datauris = re.findall(r"data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)", text)
    R.append(f"# Dissection: {path.name}")
    line(f"Title: {title.group(1).strip() if title else '(none)'}")
    h("Size")
    line(f"Total {human(len(raw))}; inline JS {human(len(js))}; inline CSS {human(len(css))}; "
         f"base64 blobs {len(b64)} ({human(sum(map(len, b64)))}); data URIs {len(datauris)} ({human(sum(len(d[1]) for d in datauris))}).")
    ext_scripts = re.findall(r"<script[^>]+src=[\"']([^\"']+)", text)
    ext_links = re.findall(r"<link[^>]+href=[\"']([^\"']+)", text)
    line("Single-file build (no external scripts)." if not ext_scripts else f"External scripts: {', '.join(ext_scripts)}")

    # ---------- stack ----------
    h("Stack")
    code = js + "\n".join(ext_scripts)  # library signatures: JavaScript only, CSS leftovers mislead
    found = [name for name, pats in FRAMEWORKS if any(re.search(p, code) for p in pats)]
    if "Vite build" not in found and re.search(r"/\*\$vite\$|__vite", text):
        found.append("Vite build")
    tw = re.search(r"tailwindcss v([\d.]+)", text)
    if tw:
        found.append(f"Tailwind {tw.group(1)}")
    line(", ".join(found) or "No known framework signatures (hand-written or unusual build).")
    if re.search(r"window\.fetch\s*=", text):
        line("Wraps `window.fetch` (often used to serve embedded files offline).")
    if re.search(r"location\.hash", text) or re.search(r"createHash(History|Router)|Gn\(\)|hashHistory", text):
        line("Uses hash-based navigation, which works from a local file.")

    # ---------- fonts ----------
    h("Fonts")
    gf = [l for l in ext_links if "fonts.googleapis" in l and "family=" in l]
    for l in gf:
        fams = re.findall(r"family=([^:&]+)", l)
        line(f"Google Fonts (network): {', '.join(f.replace('+', ' ') for f in fams)}")
    ff = re.findall(r"@font-face\s*\{[^}]*font-family\s*:\s*([^;]+)", css)
    if ff:
        line(f"@font-face: {', '.join(sorted(set(x.strip() for x in ff)))}")
    fvars = sorted({(n, v) for _, n, v, _ in css_vars(css) if n.startswith("--font") and not is_tailwind_default(n)})
    for n, v in fvars[:8]:
        line(f"`{n}`: {v}")

    # ---------- tokens ----------
    h("Design tokens")
    vs = css_vars(css)
    custom = [(s, n, v, d) for s, n, v, d in vs if not is_tailwind_default(n)]
    light = {n: v for s, n, v, d in custom if not d}
    dark = {n: v for s, n, v, d in custom if d}
    line(f"{len(light)} custom properties (framework defaults removed); dark values for {len(dark)}.")
    if not dark:
        line("**No dark-mode token set found.**")
    if light:
        line("\n| Token | Light | Dark |\n|---|---|---|")
        for n, v in list(light.items())[:60]:
            line(f"| `{n}` | {v[:60]} | {dark.get(n, '')[:60]} |")
        if len(light) > 60:
            line(f"\n…and {len(light) - 60} more.")

    # ---------- component classes ----------
    h("House component classes")
    classes = set(re.findall(r"\.([a-zA-Z][\w-]*)(?=[\s,:{.>\[+~)])", css))
    by_prefix = defaultdict(set)
    for c in classes:
        p = c.split("-")[0]
        if p not in TAILWIND_PREFIXES and not c[0].isdigit():
            by_prefix[p].add(c)
    house = sorted(((p, s) for p, s in by_prefix.items() if len(s) >= 4), key=lambda x: -len(x[1]))[:4]
    if house:
        for p, s in house:
            line(f"`{p}-*` ({len(s)}): " + ", ".join(sorted(s)[:30]))
    else:
        line("No prefixed component system found; styling is utilities or ad hoc.")
    radius = re.findall(r"--radius\s*:\s*([^;]+)", css)
    if radius:
        line(f"`--radius`: {', '.join(sorted(set(radius)))}")

    # ---------- motion ----------
    h("Motion")
    kf = sorted(set(re.findall(r"@keyframes\s+([\w-]+)", text)))
    reduce_blocks = " ".join(m.group(0) for m in re.finditer(r"prefers-reduced-motion\s*:\s*reduce\)\s*\{(?:[^{}]|\{[^{}]*\})*\}", text))
    global_guard = bool(re.search(r"prefers-reduced-motion\s*:\s*reduce\)\s*\{\s*\*", text))
    unguarded = []
    for k in kf:
        users = set(re.findall(rf"([.#][\w-]+)[^{{}}]*\{{[^{{}}]*animation[^;{{}}]*\b{re.escape(k)}\b", text))
        if not global_guard and users and not any(u.lstrip(".#") in reduce_blocks for u in users):
            unguarded.append(f"{k} (used by {', '.join(sorted(users)[:3])})")
    line(f"{len(kf)} keyframes: {', '.join(kf[:20])}{'…' if len(kf) > 20 else ''}")
    line("Reduced-motion rule: " + ("global (`*`)" if global_guard else "per-class" if reduce_blocks else "**none**"))
    if unguarded:
        line("**Not covered by reduced motion:** " + "; ".join(unguarded[:10]))
    if re.search(r"setInterval\(", js):
        line("Uses `setInterval` (check for auto-play and a pause control).")

    # ---------- routes ----------
    h("Routes")
    routes = sorted(set(re.findall(r"path\s*:\s*[`'\"](/[^`'\"]*)[`'\"]", js)) | set(re.findall(r"<Route[^>]+path=[\"']([^\"']+)", js)))
    line(", ".join(f"`{r}`" for r in routes) if routes else "No route table found (single view, or routes built dynamically).")
    default = re.search(r"location\.hash\s*=\s*[`'\"]([^`'\"]+)", js)
    if default:
        line(f"Default route: `{default.group(1)}`")

    # ---------- embedded ----------
    h("Embedded content")
    docs = []
    for blob in b64:
        try:
            dec = base64.b64decode(blob + "=" * (-len(blob) % 4)).decode("utf-8")
        except Exception:  # noqa: BLE001
            continue
        if sum(ch.isprintable() or ch in "\n\t" for ch in dec[:2000]) / max(1, len(dec[:2000])) < 0.95:
            continue
        body_lines = dec.split("\n---", 1)[-1].splitlines() if dec.startswith("---") else dec.splitlines()
        head = next((l.strip("# ").strip() for l in body_lines if l.strip() and l.strip() != "---"), "")[:70]
        pos = text.find(blob[:40])
        key = re.search(r"[\"'`]?([\w-]+)[\"'`]?\s*:\s*[`'\"]$", text[max(0, pos - 120):pos]) if pos > 0 else None
        docs.append((key.group(1) if key else f"doc{len(docs)+1}", head, dec))
    for attrs, body in md_blocks:
        idm = re.search(r"id=[\"']([^\"']+)", attrs)
        docs.append((idm.group(1) if idm else "markdown", next((l.strip("# ") for l in body.splitlines() if l.strip()), "")[:70], body))
    if docs:
        line(f"{len(docs)} embedded text document(s):")
        for k, hd, dec in docs:
            kind = "markdown" if re.search(r"^#{1,3} ", dec, re.M) else "json" if dec.lstrip()[:1] in "[{" else "text"
            line(f"- `{k}` ({kind}, {human(len(dec))}): {hd}")
    else:
        line("No embedded text documents.")
    if datauris:
        line("Data URIs: " + ", ".join(f"{t} x{n}" for t, n in Counter(d[0] for d in datauris).most_common()))
    if a.extract and docs:
        d = Path(a.extract); d.mkdir(parents=True, exist_ok=True)
        for k, _, dec in docs:
            safe = re.sub(r"[^\w-]", "_", k)
            (d / f"{safe}.md").write_text(dec, encoding="utf-8")
        line(f"Extracted to `{d}`.")

    # ---------- network / offline ----------
    h("Network and offline risks")
    css_nc = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    hosts = Counter(re.findall(r"https?://([\w.-]+\.[a-z]{2,})", "\n".join(ext_links + ext_scripts) + css_nc))
    if hosts:
        line("Loaded from the network: " + ", ".join(f"{hst} ({n})" for hst, n in hosts.most_common()))
    rel_assets = sorted(set(re.findall(r"[`'\"(](/[\w./-]+\.(?:png|jpe?g|gif|svg|webp|pdf|woff2?|ttf|mp4|json|csv))[`'\")]", text)))
    rel_assets = [r for r in rel_assets if not r.startswith("//")]
    if rel_assets:
        line(f"**Root-relative asset paths ({len(rel_assets)}) will 404 when opened as a local file:** " + ", ".join(f"`{r[:80]}`" for r in rel_assets[:6]))
    if not hosts and not rel_assets:
        line("No network dependencies found.")

    # ---------- a11y ----------
    h("Accessibility signals")
    def n(p, s=text):
        return len(re.findall(p, s))
    hover = n(r"onMouseEnter|addEventListener\([`'\"]mouseenter|@mouseenter|onmouseover")
    focus = n(r"onFocus\b|addEventListener\([`'\"]focus(?:in)?|@focus\b|onfocus")
    line(f"Hover handlers {hover}, focus handlers {focus}" + (" (**hover without focus: explanations may be mouse-only**)" if hover and not focus else "") +
         ". In a bundle these counts include library code, so they only hint; run check.py for a real keyboard test.")
    line(f"aria attributes {n(r'aria-[a-z]+')}, role attributes {n(r'role[:=]')}, tabIndex {n(r'tab[Ii]ndex')}, "
         f"`:focus-visible` rules {n(r':focus-visible', css)}, `prefers-color-scheme` {n(r'prefers-color-scheme')}, "
         f"`prefers-reduced-motion` {n(r'prefers-reduced-motion')}, `cursor:help` / cursor-help {n(r'cursor[:-]\s*help')}")

    # ---------- personal data ----------
    h("Personal data in embedded text (scrub before sharing)")
    blob_text = text + "\n".join(d for _, _, d in docs)
    emails = sorted(set(re.findall(r"[\w.+-]+@[\w-]+\.[\w.]+", blob_text)) - {"example@example.com"})
    paths = sorted(set(re.findall(r"(?:/Users/|/home/|[A-Z]:[\\/]Users[\\/])[\w.-]+", blob_text)))
    line(f"Email addresses: {len(emails)}" + (f" (e.g. {emails[0]})" if emails else ""))
    line(f"Local user paths: {len(paths)}" + (f" ({', '.join(paths[:3])})" if paths else ""))
    line("Also search the extracted documents for people's names and confidential terms; this script cannot recognise names.")

    report = "\n".join(R) + "\n"
    if a.out:
        Path(a.out).write_text(report, encoding="utf-8")
        print(f"Wrote {a.out}")
    else:
        sys.stdout.write(report)
    if a.pretty:
        try:
            import jsbeautifier
        except ImportError:
            sys.exit("--pretty needs: pip install jsbeautifier")
        o = jsbeautifier.default_options(); o.indent_size = 2
        Path(a.pretty).write_text(jsbeautifier.beautify(js, o), encoding="utf-8")
        print(f"Wrote {a.pretty}")


if __name__ == "__main__":
    main()
