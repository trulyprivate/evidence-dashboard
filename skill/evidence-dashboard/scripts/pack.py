#!/usr/bin/env python3
"""Pack an HTML page and its local files into one offline HTML file.

Inlines <link rel="stylesheet" href="local.css">, <script src="local.js">,
<img src="local.png"> and url(local) inside the CSS as data URIs. Remote
URLs are left alone and listed, because they will not load offline.

Usage: python pack.py page.html out.html
Standard library only.
"""
import base64
import mimetypes
import re
import sys
from pathlib import Path

REMOTE = re.compile(r"^(?:https?:)?//|^data:|^#|^mailto:", re.I)


def data_uri(path: Path) -> str:
    mime = mimetypes.guess_type(path.name)[0] or ("font/woff2" if path.suffix == ".woff2" else "application/octet-stream")
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def inline_css_urls(css: str, base: Path, remote: list) -> str:
    def rep(m):
        url = m.group(2).strip()
        if REMOTE.match(url):
            if not url.startswith(("data:", "#")):
                remote.append(url)
            return m.group(0)
        p = (base / url.split("?")[0].split("#")[0]).resolve()
        return f"url({data_uri(p)})" if p.exists() else m.group(0)
    return re.sub(r"url\((['\"]?)([^'\")]+)\1\)", rep, css)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    base = src.parent
    html = src.read_text(encoding="utf-8")
    remote, missing = [], []

    def link(m):
        href = re.search(r"href=[\"']([^\"']+)", m.group(0)).group(1)
        if REMOTE.match(href):
            remote.append(href)
            return m.group(0)
        p = base / href
        if not p.exists():
            missing.append(href)
            return m.group(0)
        return f"<style>\n{inline_css_urls(p.read_text(encoding='utf-8'), p.parent, remote)}\n</style>"
    html = re.sub(r"<link\b[^>]*rel=[\"']stylesheet[\"'][^>]*>", link, html, flags=re.I)

    def script(m):
        s = m.group(1)
        if REMOTE.match(s):
            remote.append(s)
            return m.group(0)
        p = base / s
        if not p.exists():
            missing.append(s)
            return m.group(0)
        return "<script>\n" + p.read_text(encoding="utf-8").replace("</script", "<\\/script") + "\n</script>"
    html = re.sub(r"<script\b[^>]*\bsrc=[\"']([^\"']+)[\"'][^>]*>\s*</script>", script, html, flags=re.I)

    def img(m):
        s = m.group(2)
        if REMOTE.match(s):
            remote.append(s)
            return m.group(0)
        p = base / s
        if not p.exists():
            missing.append(s)
            return m.group(0)
        return f"{m.group(1)}{data_uri(p)}{m.group(3)}"
    html = re.sub(r"(<img\b[^>]*\bsrc=[\"'])([^\"']+)([\"'])", img, html, flags=re.I)
    html = re.sub(r"(<style\b[^>]*>)(.*?)(</style>)", lambda m: m.group(1) + inline_css_urls(m.group(2), base, remote) + m.group(3), html, flags=re.S | re.I)

    out.write_text(html, encoding="utf-8")
    print(f"Wrote {out} ({out.stat().st_size // 1024} KB)")
    if missing:
        print("Missing local files (left as links): " + ", ".join(sorted(set(missing))))
    if remote:
        print("Still loads from the network (will not work offline): " + ", ".join(sorted(set(remote))))


if __name__ == "__main__":
    main()
