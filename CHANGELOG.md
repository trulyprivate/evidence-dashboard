# Changelog

## 1.3.1
- **macOS support for the browser check.** Apps started from the Dock get a short PATH, so the extension now also looks where Homebrew and python.org install Python. On a Mac without Apple's developer tools it skips the `/usr/bin/python3` stub instead of opening Apple's install dialog.
- **A private Python environment** (`~/.evidence-dashboard/python` on macOS, `%LOCALAPPDATA%\evidence-dashboard\python` on Windows) is used first when present. It avoids PATH problems and Homebrew's refusal to `pip install` outside an environment, and nothing is synced to OneDrive or iCloud.
- **Optional Python setting** in the extension for a Python that lives somewhere else.
- If one Python lacks Playwright, the check now tries the next one instead of stopping.
- On Windows, per-user python.org installs are found even when they are not on PATH.
- Dashboard names that Windows reserves (`CON`, `NUL`, `COM1`…) or that end with a dot or space are refused.
- Checker: the tap test only taps terms that are visible, and a page without explanation terms passes instead of warning.
- Commands in the docs work on both systems (`python3`, or `py` on Windows).
- Extension icon added.
- **Install prompt** covers Windows and macOS, uses the documented install route (Settings > Desktop app > Manage next to Extensions > Advanced settings > Install Extension…), works whether or not Claude can run commands, and sets up the private Python environment.
- **Build** is reproducible (same sources, same hashes), prints both SHA-256 hashes and writes them into `dist/team-install-prompt.md` and `dist/SHA256SUMS.txt`.

## 1.3.0
- First shared version: skill and Claude Desktop extension with the animated process flow.
