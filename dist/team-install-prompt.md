Help me install the "Evidence Dashboard" extension (version 1.3.1) in Claude Desktop on this computer. A teammate sent me the file evidence-dashboard.mcpb. It works on Windows and macOS.

If you can run commands on this computer, run them and show me what you ran. If you can't, give me one step at a time to do myself and wait for my result before the next.

1. Find out whether this is Windows or macOS. Find evidence-dashboard.mcpb, looking in my Downloads folder first. If you can't find it, ask me where I saved it.

2. Check the file's SHA-256. It must be:
   63434b095c24263b9bf9b1cc73ab1e0b4bd82da18012dab3a12aac9bdf348e34
   - Windows (PowerShell): Get-FileHash "<full path>" -Algorithm SHA256
   - macOS (Terminal): shasum -a 256 "<full path>"
   If it differs, stop and tell me.

3. Install it in Claude Desktop: Settings > Desktop app, then Manage next to Extensions (in older versions: Settings > Extensions). Click Advanced settings, then Install Extension… in the Extension Developer section, and choose the file. Dragging the file onto that page, or double-clicking it, may also work. I will click Install myself.

4. For the dashboards folder, the suggested Documents/Dashboards is fine. Leave the Python setting empty; step 6 sets Python up where the extension finds it by itself.

5. If the Extensions page is locked or custom extensions are blocked, my organization manages extensions. Don't work around it; tell me. Two alternatives: an organization owner can add this extension for the whole team; or, if I was also sent evidence-dashboard.zip (SHA-256 91bf03b2cbd65c5a5034b93129f777ce1c31bea312df4dc2ff1fe6e5d4bfd970), I can upload it as a skill instead (Customize > Skills, with code execution turned on in Settings > Capabilities). Install only one of the two.

6. Optional: the full browser check needs Python 3.9 or later with Playwright. Ask me before installing anything.
   a. Check for Python.
      - Windows: py --version (if py isn't found, try python --version). If Python is missing, use the official installer from python.org, for my user only. Don't use winget.
      - macOS: python3 --version. If a dialog offers to install the command line developer tools, that is Apple's own installer, which includes Python; ask me whether to accept it or to use the installer from python.org instead.
   b. Create a private Python environment for the extension. The extension finds it automatically, and it sits outside OneDrive and iCloud, so nothing large gets synced.
      - Windows (PowerShell):
        py -m venv "$env:LOCALAPPDATA\evidence-dashboard\python"
        & "$env:LOCALAPPDATA\evidence-dashboard\python\Scripts\python.exe" -m pip install playwright
        & "$env:LOCALAPPDATA\evidence-dashboard\python\Scripts\python.exe" -m playwright install chromium
      - macOS (Terminal):
        python3 -m venv ~/.evidence-dashboard/python
        ~/.evidence-dashboard/python/bin/python3 -m pip install playwright
        ~/.evidence-dashboard/python/bin/python3 -m playwright install chromium
   c. If you hit certificate errors from company HTTPS inspection, use the company's CA certificate (for pip: --cert "<file>"; for the Chromium download: set NODE_EXTRA_CA_CERTS to the file) or tell me to ask IT. Never turn certificate checking off.

7. Have me confirm that the Extensions page shows Evidence Dashboard 1.3.1 switched on. If its tools don't show up in a chat, have me restart Claude Desktop. Then ask me to start a new chat and send:
   "Call dashboard_guide and tell me in three lines how the Evidence Dashboard workflow goes."
   If step 6 was done, also ask me to send:
   "Create a dashboard called install-test, pack it and check it."
   The answer should say the browser check ran and which Python it used.

8. Finish by telling me what worked, what didn't, and what you couldn't check.
