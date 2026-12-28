#!/usr/bin/env python3
"""Build the shareable files from skill/ and mcpb/.

  dist/evidence-dashboard.zip    upload as a skill in Claude
  dist/evidence-dashboard.mcpb   install as a Claude Desktop extension (Windows and macOS)
  dist/team-install-prompt.md    the install prompt, with this build's version and SHA-256 filled in
  dist/SHA256SUMS.txt            hashes of the two packages

Run after any change: python3 build.py   (Windows: py build.py)
The packages are reproducible: the same sources always give the same bytes and hashes.
Standard library only.
"""
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SKILL = ROOT / "skill" / "evidence-dashboard"
DIST = ROOT / "dist"
STAMP = (2026, 1, 1, 0, 0, 0)  # fixed timestamp so rebuilding unchanged sources gives the same hash


def files(folder):
    return sorted((p for p in folder.rglob("*") if p.is_file() and "__pycache__" not in p.parts), key=lambda p: p.as_posix())


def write_zip(out, entries):
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for src, name in sorted(entries, key=lambda e: e[1]):
            info = zipfile.ZipInfo(name, STAMP)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, src.read_bytes())
    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    print(f"{out.relative_to(ROOT).as_posix()}  {out.stat().st_size // 1024} KB, {len(entries)} files, SHA-256 {digest}")
    return digest


def main():
    DIST.mkdir(exist_ok=True)
    version = json.loads((ROOT / "mcpb" / "manifest.json").read_text(encoding="utf-8"))["version"]
    skill = [(p, f"evidence-dashboard/{p.relative_to(SKILL).as_posix()}") for p in files(SKILL)]
    zip_sha = write_zip(DIST / "evidence-dashboard.zip", skill)
    server = [(p, p.relative_to(ROOT / "mcpb").as_posix()) for p in files(ROOT / "mcpb")]
    mcpb_sha = write_zip(DIST / "evidence-dashboard.mcpb", server + [(p, f"skill/{name}") for p, name in skill])
    (DIST / "SHA256SUMS.txt").write_text(f"{mcpb_sha}  evidence-dashboard.mcpb\n{zip_sha}  evidence-dashboard.zip\n", encoding="utf-8")
    prompt = (ROOT / "install-prompt.template.md").read_text(encoding="utf-8")
    prompt = prompt.replace("{{VERSION}}", version).replace("{{MCPB_SHA256}}", mcpb_sha).replace("{{ZIP_SHA256}}", zip_sha)
    assert "{{" not in prompt, "unfilled placeholder in install-prompt.template.md"
    (DIST / "team-install-prompt.md").write_text(prompt, encoding="utf-8")
    print(f"dist/team-install-prompt.md  version {version}")


if __name__ == "__main__":
    main()
