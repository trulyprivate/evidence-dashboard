# Evidence Dashboard

Helps Claude build explainer and review dashboards where every number is traceable, every term is explained, and the result is one HTML file that opens offline. The example is a made-up pizza order ledger. It includes an animated process flow: press Run and a sample record travels gate to gate, while a panel on the right builds its JSON line by line. A second tab can show the same system as layers.

## Which file to share

| File | What it is | Use it when |
|---|---|---|
| `dist/evidence-dashboard.zip` | A Claude **skill** | Claude can run code (the usual choice) |
| `dist/evidence-dashboard.mcpb` | A Claude Desktop **extension** (Windows and macOS) | You want a one-step install, with dashboards saved straight to a folder on your computer |
| `dist/team-install-prompt.md` | A prompt a teammate pastes into Claude to be walked through installing the extension | Send it with the `.mcpb` |

Install one of the two packages, not both, so Claude does not see the same instructions twice. `dist/SHA256SUMS.txt` lists both hashes; the install prompt already contains them.

### Skill (.zip)
1. In Claude, turn on code execution (Settings > Capabilities).
2. Open Customize > Skills, add or upload a skill, and pick the zip.
3. Switch the skill on.

Claude Code: unzip into `~/.claude/skills/`.

### Extension (.mcpb), Windows and macOS
1. Claude Desktop > Settings > Desktop app, then Manage next to Extensions (older versions: Settings > Extensions).
2. Advanced settings > Install Extension…, then choose the file. Dragging the file onto that page, or double-clicking it, may also work.
3. Pick the dashboards folder. The extension writes nowhere else.

On Team and Enterprise plans an organization owner can instead upload the extension once for the whole team, so nobody passes files around. If the Extensions page is locked, extensions are managed by your organization.

Updates are not automatic: install the new `.mcpb` over the old one. The package is not signed, so check its SHA-256 (the install prompt does this).

### Pi and other MCP clients
The extension is a plain MCP server over stdio that needs only Node 18 or later. Unzip it, then point the client at `server/index.js`. For Pi (a version with `pi mcp`):

```
unzip dist/evidence-dashboard.mcpb -d ~/evidence-dashboard
pi mcp add evidence-dashboard --description "Build evidence dashboards as one offline HTML file" -- node ~/evidence-dashboard/server/index.js
pi mcp list
```

Dashboards are saved in `~/Documents/Dashboards`; set the `DASHBOARD_HOME` environment variable to use another folder.

#### Full browser check (optional)
The extension's check needs Python 3.9 or later with Playwright; without it, it runs static checks only and says so. It looks for its own private environment first, which avoids PATH problems (apps started from the Dock or Start menu get a short PATH), Homebrew's refusal to `pip install` outside an environment, and syncing to OneDrive or iCloud:

```
# macOS
python3 -m venv ~/.evidence-dashboard/python
~/.evidence-dashboard/python/bin/python3 -m pip install playwright
~/.evidence-dashboard/python/bin/python3 -m playwright install chromium

# Windows (PowerShell)
py -m venv "$env:LOCALAPPDATA\evidence-dashboard\python"
& "$env:LOCALAPPDATA\evidence-dashboard\python\Scripts\python.exe" -m pip install playwright
& "$env:LOCALAPPDATA\evidence-dashboard\python\Scripts\python.exe" -m playwright install chromium
```

Otherwise it tries, in order: the Python set in the extension's settings, its private environment, then `py`, `python`, `python3` and per-user python.org installs on Windows, or `python3`, Homebrew and python.org locations on macOS. On a Mac without Apple's developer tools it skips the `/usr/bin/python3` stub, so it never opens Apple's install dialog by surprise.

## Try it

> Make an evidence dashboard about our support-ticket queue, with an animated flow of how a ticket is triaged. The audience is team leads.

## Change it

Edit `skill/evidence-dashboard/` (content), `mcpb/` (extension) or `install-prompt.template.md` (the install prompt), then build. Use `python3` on macOS and Linux, `py` on Windows:

```
python3 build.py
```

After editing `assets/starter-src.html`, repack the ready-made page first:

```
python3 skill/evidence-dashboard/scripts/pack.py skill/evidence-dashboard/assets/starter-src.html skill/evidence-dashboard/assets/starter.html
```

Raise `version` in `mcpb/manifest.json` when you share a new extension build. The build is reproducible (same sources, same hashes), prints both SHA-256 hashes, and writes them into `dist/team-install-prompt.md`, so the prompt always matches the files.

## Limits

- The example template is a ledger: records, four writers, events, and two buckets (Held and Delivered). Other shapes need changes to the engine, not only to `CONFIG`.
- Fonts are embedded under the SIL Open Font Licence; the licence texts are in `assets/fonts/`.
- Anything embedded in a packed dashboard travels with it. Check for names, local paths and confidential terms before sharing one.

## Licence

MIT, see [LICENSE](LICENSE). The embedded fonts (Inter, DM Serif Display, JetBrains Mono) are not covered by it: they stay under the SIL Open Font Licence, with the texts in `skill/evidence-dashboard/assets/fonts/`.
