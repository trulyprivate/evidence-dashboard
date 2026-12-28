'use strict';
// Evidence Dashboard MCP server: JSON-RPC over stdio, Node standard library only.
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');

const SKILL = path.join(__dirname, '..', 'skill', 'evidence-dashboard');
const VERSION = require('../manifest.json').version;
const PROMPT = require('../manifest.json').prompts[0];

const configured = process.env.DASHBOARD_HOME;
const HOME = configured && !configured.includes('${') ? configured : path.join(os.homedir(), 'Documents', 'Dashboards');

const DOCS = {
  workflow: 'SKILL.md',
  'design-notes': 'references/design-notes.md',
  patterns: 'references/patterns.md',
  'visual-system': 'references/visual-system.md',
  copy: 'references/copy.md',
  prompts: 'references/prompts.md',
  'vue-notes': 'references/vue-notes.md',
};
const PROJECT_FILES = ['starter-src.html', 'house-style.css', 'fonts.css', 'flow.css', 'flow.js'];

const HOST_NOTE = [
  '## Running through the Evidence Dashboard extension',
  'You have no shell here. Use the tools instead of the commands below:',
  '- copy the template -> dashboard_new',
  '- edit CONFIG or other text -> dashboard_read, dashboard_set_config, dashboard_replace',
  '- python scripts/pack.py -> dashboard_pack',
  '- python scripts/check.py -> dashboard_check',
  `Dashboards are saved under: ${HOME}`,
  '',
].join('\n');

// ---------- paths ----------
function safeName(name, what) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,80}$/.test(name)) {
    throw new Error(`Invalid ${what}: use letters, numbers, spaces, dots, dashes or underscores, with no folders.`);
  }
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(name) || /[. ]$/.test(name)) {
    throw new Error(`Invalid ${what}: "${name}" is reserved on Windows or ends with a dot or space. Pick another name.`);
  }
  return name;
}
const projectDir = name => path.join(HOME, safeName(name, 'dashboard name'));
function projectFile(name, file) {
  const p = path.join(projectDir(name), safeName(file || 'starter-src.html', 'file name'));
  if (!fs.existsSync(p)) throw new Error(`Not found: ${p}. Create the dashboard with dashboard_new first.`);
  if (fs.lstatSync(p).isSymbolicLink()) throw new Error(`Refusing to follow a link: ${p}`);
  return p;
}

// ---------- finding Python for the browser check ----------
// Apps started from the Dock, Start menu or Finder get a short PATH, so look in the usual install places too.
// A private environment made for the extension comes first (see the install prompt).
const PRIVATE_PYTHON = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'evidence-dashboard', 'python', 'Scripts', 'python.exe')
  : path.join(os.homedir(), '.evidence-dashboard', 'python', 'bin', 'python3');

function pythonCandidates() {
  const list = [];
  const chosen = process.env.DASHBOARD_PYTHON;
  if (chosen && !chosen.includes('${')) list.push(chosen);
  list.push(PRIVATE_PYTHON);
  if (process.platform === 'win32') {
    list.push('py', 'python', 'python3');
    const base = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs', 'Python');
    try {
      for (const d of fs.readdirSync(base).filter(d => /^Python3\d+/i.test(d)).sort((x, y) => y.localeCompare(x, undefined, { numeric: true }))) {
        list.push(path.join(base, d, 'python.exe'));
      }
    } catch { /* no per-user python.org install */ }
  } else {
    list.push('python3');
    if (process.platform === 'darwin') list.push('/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/Library/Frameworks/Python.framework/Versions/Current/bin/python3');
    else list.push('/usr/local/bin/python3', '/usr/bin/python3');
    list.push('python');
  }
  return [...new Set(list)];
}

// On macOS, /usr/bin/python3 is a stub until Apple's developer tools are installed: running it opens an install dialog.
function isMacStub(cmd) {
  if (process.platform !== 'darwin') return false;
  let resolved = cmd;
  if (!cmd.includes('/')) resolved = (spawnSync('/usr/bin/which', [cmd], { encoding: 'utf8' }).stdout || '').trim();
  if (!['/usr/bin/python3', '/usr/bin/python'].includes(resolved)) return false;
  return spawnSync('/usr/bin/xcode-select', ['-p'], { encoding: 'utf8' }).status !== 0;
}

const SETUP_HINT = process.platform === 'win32'
  ? `py -m venv "${path.dirname(path.dirname(PRIVATE_PYTHON))}", then "${PRIVATE_PYTHON}" -m pip install playwright, then "${PRIVATE_PYTHON}" -m playwright install chromium`
  : `python3 -m venv ${path.dirname(path.dirname(PRIVATE_PYTHON))}, then ${PRIVATE_PYTHON} -m pip install playwright, then ${PRIVATE_PYTHON} -m playwright install chromium`;

// ---------- packing (same behaviour as scripts/pack.py) ----------
const REMOTE = /^(?:https?:)?\/\/|^data:|^#|^mailto:/i;
const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

function pack(src) {
  const base = path.dirname(src);
  const remote = [], missing = [];
  // Only inline files that sit inside the dashboard folder.
  const local = (ref, from) => {
    const p = path.resolve(from, ref.split('?')[0].split('#')[0]);
    const rel = path.relative(base, p);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(p) || !fs.statSync(p).isFile()) return null;
    const real = path.relative(fs.realpathSync(base), fs.realpathSync(p));
    return real.startsWith('..') || path.isAbsolute(real) ? null : p;
  };
  const dataUri = p => `data:${MIME[path.extname(p).toLowerCase()] || 'application/octet-stream'};base64,${fs.readFileSync(p).toString('base64')}`;
  const cssUrls = (css, from) => css.replace(/url\((['"]?)([^'")]+)\1\)/g, (all, _q, raw) => {
    const url = raw.trim();
    if (REMOTE.test(url)) { if (!/^(data:|#)/.test(url)) remote.push(url); return all; }
    const p = local(url, from);
    return p ? `url(${dataUri(p)})` : all;
  });

  let html = fs.readFileSync(src, 'utf8');
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, tag => {
    const href = (tag.match(/href=["']([^"']+)/) || [])[1];
    if (!href) return tag;
    if (REMOTE.test(href)) { remote.push(href); return tag; }
    const p = local(href, base);
    if (!p) { missing.push(href); return tag; }
    return `<style>\n${cssUrls(fs.readFileSync(p, 'utf8'), path.dirname(p))}\n</style>`;
  });
  html = html.replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, ref) => {
    if (REMOTE.test(ref)) { remote.push(ref); return tag; }
    const p = local(ref, base);
    if (!p) { missing.push(ref); return tag; }
    return `<script>\n${fs.readFileSync(p, 'utf8').replace(/<\/script/g, '<\\/script')}\n</script>`;
  });
  html = html.replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (tag, a, ref, b) => {
    if (REMOTE.test(ref)) { remote.push(ref); return tag; }
    const p = local(ref, base);
    if (!p) { missing.push(ref); return tag; }
    return a + dataUri(p) + b;
  });
  html = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_all, a, css, b) => a + cssUrls(css, base) + b);
  return { html, remote: [...new Set(remote)], missing: [...new Set(missing)] };
}

// ---------- tools ----------
const str = description => ({ type: 'string', description });
const int = description => ({ type: 'integer', description });
const obj = (properties, required = []) => ({ type: 'object', properties, required });

const TOOLS = {
  dashboard_guide: {
    description: 'Read the evidence-dashboard workflow or a reference note. Call this before building or reviewing any dashboard.',
    inputSchema: obj({ doc: { type: 'string', enum: Object.keys(DOCS), description: 'Defaults to workflow' } }),
    run({ doc = 'workflow' }) {
      if (!Object.hasOwn(DOCS, doc)) throw new Error(`Unknown doc. Choose one of: ${Object.keys(DOCS).join(', ')}`);
      return (doc === 'workflow' ? HOST_NOTE : '') + fs.readFileSync(path.join(SKILL, DOCS[doc]), 'utf8');
    },
  },
  dashboard_new: {
    description: 'Create a new dashboard folder holding the example template (starter-src.html), the house style and the animated flow chart (CONFIG.flow).',
    inputSchema: obj({ name: str('Folder name for the dashboard, for example "review-queue"') }, ['name']),
    run({ name }) {
      const dir = projectDir(name);
      if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} already exists and is not empty. Pick another name.`);
      fs.mkdirSync(dir, { recursive: true });
      for (const f of PROJECT_FILES) fs.copyFileSync(path.join(SKILL, 'assets', f), path.join(dir, f));
      return `Created ${dir}\nFiles: ${PROJECT_FILES.join(', ')}\nThe content lives in "const CONFIG = {...};" inside starter-src.html. Read it with dashboard_read before replacing it.`;
    },
  },
  dashboard_read: {
    description: 'Read numbered lines from a dashboard file. In the template, CONFIG runs from "const CONFIG = {" to the ENGINE comment.',
    inputSchema: obj({ name: str('Dashboard name'), file: str('Defaults to starter-src.html'), from_line: int('First line, default 1'), to_line: int('Last line, default from_line + 399') }, ['name']),
    run({ name, file, from_line = 1, to_line }) {
      const lines = fs.readFileSync(projectFile(name, file), 'utf8').split('\n');
      const from = Math.max(1, from_line);
      const to = Math.min(lines.length, to_line || from + 399);
      const find = re => lines.findIndex(l => re.test(l)) + 1;
      const [c, e] = [find(/^const CONFIG = \{/), find(/^\s+ENGINE\s*$/)];
      const body = lines.slice(from - 1, to).map((l, i) => `${from + i}\t${l.length > 600 ? l.slice(0, 600) + ' …[truncated]' : l}`).join('\n');
      return `Lines ${from}-${to} of ${lines.length}${c ? `. CONFIG starts at line ${c}, the engine at about line ${e}` : ''}.\n${body}`;
    },
  },
  dashboard_set_config: {
    description: 'Replace the whole CONFIG object in starter-src.html. Keep the same keys as the template (read it first).',
    inputSchema: obj({ name: str('Dashboard name'), config: { type: 'object', description: 'The complete new CONFIG' } }, ['name', 'config']),
    run({ name, config }) {
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('config must be a JSON object.');
      const p = projectFile(name);
      const html = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
      const re = /const CONFIG = \{[\s\S]*?\n\};\n/;
      const old = html.match(re);
      if (!old) throw new Error('No "const CONFIG = {...};" block found.');
      let missing = [];
      try { missing = Object.keys(JSON.parse(old[0].slice('const CONFIG = '.length, -2))).filter(k => !(k in config) && k !== 'flow'); } catch { /* hand-edited CONFIG: not JSON */ }
      if (missing.length) throw new Error(`config is missing top-level keys the template reads: ${missing.join(', ')}. Nothing was changed.`);
      const block = `const CONFIG = ${JSON.stringify(config, null, 1).replace(/<\//g, '<\\/')};\n`;
      fs.writeFileSync(p, html.replace(re, () => block));
      return 'CONFIG replaced. Run dashboard_pack, then dashboard_check.';
    },
  },
  dashboard_replace: {
    description: 'Replace one exact, unique piece of text in a dashboard file.',
    inputSchema: obj({ name: str('Dashboard name'), file: str('Defaults to starter-src.html'), old_text: str('Text to find; must occur exactly once'), new_text: str('Replacement') }, ['name', 'old_text', 'new_text']),
    run({ name, file, old_text, new_text }) {
      if (!old_text || typeof new_text !== 'string') throw new Error('old_text and new_text are required.');
      const p = projectFile(name, file);
      const text = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
      const n = text.split(old_text).length - 1;
      if (n !== 1) throw new Error(`old_text occurs ${n} times; it must occur exactly once. Nothing was changed.`);
      fs.writeFileSync(p, text.replace(old_text, () => new_text));
      return `Replaced in ${p}`;
    },
  },
  dashboard_pack: {
    description: 'Inline the styles, fonts and local files of starter-src.html into one offline HTML file named after the dashboard.',
    inputSchema: obj({ name: str('Dashboard name') }, ['name']),
    run({ name }) {
      const src = projectFile(name);
      const out = path.join(projectDir(name), `${name}.html`);
      const { html, remote, missing } = pack(src);
      fs.writeFileSync(out, html);
      return [`Wrote ${out} (${Math.round(Buffer.byteLength(html) / 1024)} KB)`,
        missing.length ? `Missing local files (left as links): ${missing.join(', ')}` : '',
        remote.length ? `Still loads from the network (will not work offline): ${remote.join(', ')}` : ''].filter(Boolean).join('\n');
    },
  },
  dashboard_check: {
    description: 'Check the packed dashboard. Uses the full browser check when Python and Playwright are installed, otherwise static checks only.',
    inputSchema: obj({ name: str('Dashboard name'), route: { type: 'string', enum: ['', 'flow', 'specs'], description: 'Page to check, default the first page' } }, ['name']),
    run({ name, route = '' }) {
      if (!['', 'flow', 'specs'].includes(route)) throw new Error('route must be "", "flow" or "specs".');
      const file = projectFile(name, `${name}.html`);
      const html = fs.readFileSync(file, 'utf8');
      const text = html.replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, 'data:…');
      const found = re => [...new Set(text.match(re) || [])];
      const remote = found(/(?:src=["']|url\(["']?|<link[^>]+href=["'])https?:\/\/[^"')\s>]+/g);
      const emails = found(/[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/g);
      const paths = found(/(?:\/Users\/|\/home\/|[A-Z]:[\\/]{1,2}Users[\\/]{1,2})[\w.-]+/g);
      const statics = [
        'Static checks:',
        remote.length ? `FAIL loads from the network: ${remote.join(', ')}` : 'PASS no remote assets found',
        emails.length ? `WARN email addresses in the file: ${emails.join(', ')}` : 'PASS no email addresses found',
        paths.length ? `WARN local user paths in the file: ${paths.join(', ')}` : 'PASS no local user paths found',
        'Personal names and confidential terms cannot be detected automatically.',
      ].join('\n');

      const out = path.join(projectDir(name), 'dashboard-check');
      const tried = [];
      let why = 'Python 3 was not found';
      for (const python of pythonCandidates()) {
        if (path.isAbsolute(python) && !fs.existsSync(python)) continue;
        if (isMacStub(python)) { tried.push(`${python}: Apple's developer tools are not installed`); continue; }
        const r = spawnSync(python, [path.join(SKILL, 'scripts', 'check.py'), file, '--out', out, ...(route ? ['--hash', `#/${route}`] : [])],
          { encoding: 'utf8', timeout: 180000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, windowsHide: true });
        if (r.stdout && r.stdout.includes('# Dashboard check')) return `${statics}\n\nBrowser check (Python: ${python}; screenshots in ${out}):\n${r.stdout}`;
        // Not a real interpreter here (absent, or the Windows Store alias): try the next one.
        if (r.error?.code === 'ENOENT' || /Python was not found/.test(r.stderr || '')) continue;
        const last = (r.stderr || '').trim().split('\n').pop() || r.error?.message || `exit code ${r.status}`;
        tried.push(`${python}: ${last}`);
        if (/Playwright is missing/.test(r.stderr || '')) { why = 'Playwright is not installed for the Python found'; continue; }
        why = last;
        break;
      }
      return `${statics}\n\nBrowser check NOT RUN: ${why}.${tried.length ? `\nTried: ${tried.join(' | ')}` : ''}\nLayout, contrast, touch, dark mode and the page's self-checks are unverified. To enable the check: ${SETUP_HINT}. Or set the extension's Python setting to a Python that has Playwright.`;
    },
  },
};

// ---------- protocol ----------
const send = msg => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');

function handle(method, params = {}) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: params.protocolVersion || '2025-06-18',
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: 'evidence-dashboard', version: VERSION },
        instructions: 'For any dashboard request, call dashboard_guide first and follow its workflow.',
      };
    case 'ping': return {};
    case 'tools/list':
      return { tools: Object.entries(TOOLS).map(([name, { description, inputSchema }]) => ({ name, description, inputSchema })) };
    case 'tools/call': {
      if (!Object.hasOwn(TOOLS, params.name)) throw Object.assign(new Error(`Unknown tool: ${params.name}`), { code: -32602 });
      try {
        return { content: [{ type: 'text', text: TOOLS[params.name].run(params.arguments || {}) }] };
      } catch (e) {
        return { content: [{ type: 'text', text: e.message }], isError: true };
      }
    }
    case 'prompts/list':
      return { prompts: [{ name: PROMPT.name, description: PROMPT.description, arguments: PROMPT.arguments.map(name => ({ name, required: true })) }] };
    case 'prompts/get': {
      if (params.name !== PROMPT.name) throw Object.assign(new Error('Unknown prompt'), { code: -32602 });
      const text = PROMPT.text.replace(/\$\{arguments\.(\w+)\}/g, (_m, k) => String((params.arguments || {})[k] ?? ''));
      return { description: PROMPT.description, messages: [{ role: 'user', content: { type: 'text', text } }] };
    }
    default: throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
  }
}

module.exports = { TOOLS, handle, safeName, pythonCandidates, isMacStub };
if (require.main === module) readline.createInterface({ input: process.stdin }).on('line', line => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (msg.id === undefined || !msg.method) return; // notifications and responses need no reply
  try {
    send({ id: msg.id, result: handle(msg.method, msg.params) });
  } catch (e) {
    send({ id: msg.id, error: { code: e.code || -32603, message: e.message } });
  }
});
