const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const yaml = require('js-yaml');
const { buildPortfolio, parseCmsFrontmatter } = require('./build');

const BASE_DIR = __dirname;
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 8080);
const AUTH_FILE = path.join(BASE_DIR, '.studio-auth.json');
const SESSION_COOKIE = 'abid_studio_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_JSON_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon'
};

const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
const ALLOWED_UPLOAD_FOLDERS = new Set(['university', 'uploads', 'projects', 'testimonials', 'root']);
const loginAttempts = new Map();

function resetAuthIfRequested() {
  if (process.argv.includes('--reset-auth')) {
    if (fs.existsSync(AUTH_FILE)) {
      fs.unlinkSync(AUTH_FILE);
      console.log('Removed .studio-auth.json. Visit /studio to set a new local admin password.');
    } else {
      console.log('No .studio-auth.json file found; setup is already open.');
    }
    process.exit(0);
  }
}

function readAuthConfig() {
  if (!fs.existsSync(AUTH_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeAuthConfig(cfg) {
  fs.writeFileSync(AUTH_FILE, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

function ensureQuickToken(authCfg) {
  if (!authCfg) return null;
  if (typeof authCfg.quickToken === 'string' && authCfg.quickToken.length >= 32) {
    return authCfg;
  }
  const updated = {
    ...authCfg,
    quickToken: crypto.randomBytes(24).toString('hex')
  };
  writeAuthConfig(updated);
  return updated;
}

function verifyQuickToken(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) {
    return false;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function signSession(username, secret) {
  const payload = Buffer.from(
    JSON.stringify({ username, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token, authCfg) {
  if (!token || !authCfg?.sessionSecret) return null;
  const parts = String(token).split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', authCfg.sessionSecret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.username || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  });
  return out;
}

function sessionCookieHeader(value, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}`;
}

function isLoopback(req) {
  const addr = req.socket?.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function checkSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === req.headers.host;
  } catch {
    return false;
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_JSON_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function isValidSlug(slug) {
  return /^[a-zA-Z0-9_-]{1,120}$/.test(String(slug || ''));
}

function slugify(text) {
  return String(text || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'item';
}

function readYamlSafe(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return yaml.load(fs.readFileSync(filePath, 'utf8')) || {};
}

function writeYamlSafe(filePath, obj) {
  const content = yaml.dump(obj, { lineWidth: 100, noRefs: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function serializeMarkdownWithFrontmatter(frontmatterObj, body = '') {
  const cleanFm = {};
  Object.entries(frontmatterObj).forEach(([key, value]) => {
    if (value !== undefined) cleanFm[key] = value;
  });
  const fmYaml = yaml.dump(cleanFm, { lineWidth: 100, noRefs: true }).trimEnd();
  const bodyStr = String(body || '').replace(/^\r?\n+/, '');
  return bodyStr ? `---\n${fmYaml}\n---\n${bodyStr}\n` : `---\n${fmYaml}\n---\n`;
}

function listProjects() {
  const dir = path.join(BASE_DIR, 'content/projects');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const { data } = parseCmsFrontmatter(path.join(dir, f));
      return {
        slug: f.replace(/\.md$/, ''),
        title: data.title || '',
        description: data.description || '',
        tech: data.tech || '',
        github_url: data.github_url || '',
        demo_url: data.demo_url || '',
        video_url: data.video_url || '',
        image: data.image || '',
        category: data.category || 'Software',
        stars: Number(data.stars) || 0,
        forks: Number(data.forks) || 0,
        featured: Boolean(data.featured),
        order: Number(data.order) || 0,
        date: data.date ? String(data.date) : ''
      };
    })
    .sort((a, b) => a.order - b.order);
}

function listBlogPosts() {
  const dir = path.join(BASE_DIR, 'content/blog');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const { data, body } = parseCmsFrontmatter(path.join(dir, f));
      return {
        slug: f.replace(/\.md$/, ''),
        title: data.title || '',
        date: data.date ? String(data.date) : '',
        badge: data.badge || 'Article',
        excerpt: data.excerpt || '',
        tags: data.tags ? String(data.tags) : '',
        cover: data.cover || '',
        body: body || ''
      };
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function listMediaFiles() {
  const assetsDir = path.join(BASE_DIR, 'assets');
  const results = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && !entry.name.startsWith('.')) {
        const ext = path.extname(entry.name).toLowerCase();
        if (ALLOWED_IMAGE_EXTS.has(ext) || ext === '.pdf') {
          const rel = './' + path.relative(BASE_DIR, full).split(path.sep).join('/');
          const stat = fs.statSync(full);
          results.push({
            name: entry.name,
            path: rel,
            size: stat.size,
            type: ext === '.pdf' ? 'pdf' : 'image',
            modifiedAt: stat.mtime.toISOString()
          });
        }
      }
    }
  }

  walk(assetsDir);
  results.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return results;
}

function handleUpload(body) {
  const rawName = String(body.filename || 'upload').trim();
  const folder = String(body.folder || 'uploads').trim();
  const dataUrl = String(body.dataUrl || '');

  if (!ALLOWED_UPLOAD_FOLDERS.has(folder)) {
    return { status: 400, payload: { error: 'Unsupported upload folder' } };
  }

  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { status: 400, payload: { error: 'Expected base64 dataUrl payload' } };
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return { status: 400, payload: { error: 'File must be between 1 byte and 10 MB' } };
  }

  const ext = path.extname(rawName).toLowerCase();
  const baseName = slugify(path.basename(rawName, ext));

  if (folder === 'root' || ext === '.pdf') {
    if (ext !== '.pdf') {
      return { status: 400, payload: { error: 'Only PDF files are allowed for resume upload' } };
    }
    const targetName = body.asResume ? 'resume.pdf' : `${baseName}.pdf`;
    const targetPath = path.join(BASE_DIR, 'assets', targetName);
    fs.writeFileSync(targetPath, buffer);
    if (body.asResume) {
      const resumePath = path.join(BASE_DIR, 'content/resume.yml');
      const resumeCfg = readYamlSafe(resumePath);
      resumeCfg.filename = targetName;
      writeYamlSafe(resumePath, resumeCfg);
      buildPortfolio();
    }
    return { status: 201, payload: { ok: true, path: `./assets/${targetName}`, filename: targetName } };
  }

  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    return { status: 400, payload: { error: 'Only PNG, JPG, WEBP, GIF, and SVG images are supported' } };
  }

  const targetDir = path.join(BASE_DIR, 'assets/images', folder);
  fs.mkdirSync(targetDir, { recursive: true });
  const stamp = Date.now().toString(36);
  const fileName = `${baseName}-${stamp}${ext}`;
  const targetPath = path.join(targetDir, fileName);
  fs.writeFileSync(targetPath, buffer);

  return {
    status: 201,
    payload: {
      ok: true,
      path: `./assets/images/${folder}/${fileName}`,
      filename: fileName
    }
  };
}

function getAuthenticatedSession(req) {
  const authCfg = readAuthConfig();
  if (!authCfg) return { setupRequired: true, session: null, authCfg: null };
  const cookies = parseCookies(req);
  const session = verifySession(cookies[SESSION_COOKIE], authCfg);
  return { setupRequired: false, session, authCfg };
}

function isRateLimited(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec) return false;
  if (Date.now() > rec.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return rec.count >= 5;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const existing = loginAttempts.get(ip);
  if (!existing || now > existing.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60 * 1000 });
  } else {
    existing.count += 1;
  }
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();

  if (['POST', 'PUT', 'DELETE'].includes(method) && !checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Forbidden cross-origin request' });
  }

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, backend: 'local-studio', node: process.version });
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const { setupRequired, session } = getAuthenticatedSession(req);
    return sendJson(res, 200, {
      setupRequired,
      authenticated: Boolean(session),
      username: session?.username || null
    });
  }

  if (method === 'POST' && pathname === '/api/auth/setup') {
    if (!isLoopback(req)) {
      return sendJson(res, 403, { error: 'Local setup is only allowed from localhost' });
    }
    if (readAuthConfig()) {
      return sendJson(res, 409, { error: 'Admin account is already configured' });
    }
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (username.length < 3 || username.length > 40) {
      return sendJson(res, 400, { error: 'Username must be 3 to 40 characters' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: 'Password must be at least 6 characters' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const sessionSecret = crypto.randomBytes(32).toString('hex');
    const quickToken = crypto.randomBytes(24).toString('hex');
    const cfg = {
      username,
      salt,
      hash: hashPassword(password, salt),
      sessionSecret,
      quickToken,
      createdAt: new Date().toISOString()
    };
    writeAuthConfig(cfg);
    const token = signSession(username, sessionSecret);
    return sendJson(
      res,
      201,
      { ok: true, username, quickPath: `/studio?key=${quickToken}` },
      { 'Set-Cookie': sessionCookieHeader(token, Math.floor(SESSION_TTL_MS / 1000)) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const ip = req.socket?.remoteAddress || 'local';
    if (isRateLimited(ip)) {
      return sendJson(res, 429, { error: 'Too many failed login attempts. Wait 60 seconds and try again.' });
    }
    const authCfg = readAuthConfig();
    if (!authCfg) {
      return sendJson(res, 400, { error: 'Admin account not set up yet' });
    }
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    if (
      username !== authCfg.username ||
      !verifyPassword(password, authCfg.salt, authCfg.hash)
    ) {
      recordFailedLogin(ip);
      return sendJson(res, 401, { error: 'Invalid username or password' });
    }

    loginAttempts.delete(ip);
    const token = signSession(authCfg.username, authCfg.sessionSecret);
    return sendJson(
      res,
      200,
      { ok: true, username: authCfg.username },
      { 'Set-Cookie': sessionCookieHeader(token, Math.floor(SESSION_TTL_MS / 1000)) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/key-login') {
    if (!isLoopback(req)) {
      return sendJson(res, 403, { error: 'Secret quick-access links only work from localhost' });
    }
    const ip = req.socket?.remoteAddress || 'local';
    if (isRateLimited(ip)) {
      return sendJson(res, 429, { error: 'Too many failed login attempts. Wait 60 seconds and try again.' });
    }
    const authCfg = ensureQuickToken(readAuthConfig());
    if (!authCfg) {
      return sendJson(res, 400, { error: 'Admin account not set up yet' });
    }
    const body = await readJsonBody(req);
    const key = String(body.key || '').trim();
    if (!verifyQuickToken(key, authCfg.quickToken)) {
      recordFailedLogin(ip);
      return sendJson(res, 401, { error: 'Invalid or expired secret link key' });
    }
    loginAttempts.delete(ip);
    const token = signSession(authCfg.username, authCfg.sessionSecret);
    return sendJson(
      res,
      200,
      { ok: true, username: authCfg.username },
      { 'Set-Cookie': sessionCookieHeader(token, Math.floor(SESSION_TTL_MS / 1000)) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const authCfg = readAuthConfig();
    if (authCfg) {
      authCfg.sessionSecret = crypto.randomBytes(32).toString('hex');
      writeAuthConfig(authCfg);
    }
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': sessionCookieHeader('', 0) }
    );
  }

  // Require valid authentication for all other API endpoints
  const { setupRequired, session, authCfg: rawAuthCfg } = getAuthenticatedSession(req);
  if (setupRequired || !session) {
    return sendJson(res, 401, { error: 'Authentication required', setupRequired });
  }
  const authCfg = ensureQuickToken(rawAuthCfg);

  if (method === 'GET' && pathname === '/api/auth/quick-link') {
    return sendJson(res, 200, {
      ok: true,
      path: `/studio?key=${authCfg.quickToken}`,
      key: authCfg.quickToken
    });
  }

  if (method === 'POST' && pathname === '/api/auth/rotate-key') {
    const newQuickToken = crypto.randomBytes(24).toString('hex');
    const updated = {
      ...authCfg,
      quickToken: newQuickToken,
      updatedAt: new Date().toISOString()
    };
    writeAuthConfig(updated);
    return sendJson(res, 200, {
      ok: true,
      path: `/studio?key=${newQuickToken}`,
      key: newQuickToken
    });
  }

  if (method === 'POST' && pathname === '/api/auth/change-password') {
    const body = await readJsonBody(req);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    const newUsername = String(body.username || authCfg.username).trim();

    if (!verifyPassword(currentPassword, authCfg.salt, authCfg.hash)) {
      return sendJson(res, 401, { error: 'Current password is incorrect' });
    }
    if (newUsername.length < 3 || newUsername.length > 40) {
      return sendJson(res, 400, { error: 'Username must be 3 to 40 characters' });
    }
    if (newPassword.length < 6) {
      return sendJson(res, 400, { error: 'New password must be at least 6 characters' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const sessionSecret = crypto.randomBytes(32).toString('hex');
    const updated = {
      username: newUsername,
      salt,
      hash: hashPassword(newPassword, salt),
      sessionSecret,
      quickToken: authCfg.quickToken || crypto.randomBytes(24).toString('hex'),
      createdAt: authCfg.createdAt,
      updatedAt: new Date().toISOString()
    };
    writeAuthConfig(updated);
    const token = signSession(newUsername, sessionSecret);
    return sendJson(
      res,
      200,
      { ok: true, username: newUsername },
      { 'Set-Cookie': sessionCookieHeader(token, Math.floor(SESSION_TTL_MS / 1000)) }
    );
  }

  if (method === 'GET' && pathname === '/api/site') {
    const site = readYamlSafe(path.join(BASE_DIR, 'content/site.yml'));
    const resume = readYamlSafe(path.join(BASE_DIR, 'content/resume.yml'));
    let summary = {};
    const summaryPath = path.join(BASE_DIR, 'content/build-summary.json');
    if (fs.existsSync(summaryPath)) {
      summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    }
    return sendJson(res, 200, { site, resume, summary });
  }

  if (method === 'PUT' && pathname === '/api/site') {
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendJson(res, 400, { error: 'Invalid site payload' });
    }
    writeYamlSafe(path.join(BASE_DIR, 'content/site.yml'), body);
    const summary = buildPortfolio();
    return sendJson(res, 200, { ok: true, site: body, summary });
  }

  if (method === 'GET' && pathname === '/api/resume') {
    return sendJson(res, 200, { resume: readYamlSafe(path.join(BASE_DIR, 'content/resume.yml')) });
  }

  if (method === 'PUT' && pathname === '/api/resume') {
    const body = await readJsonBody(req);
    const resume = {
      filename: String(body.filename || 'resume.pdf').trim(),
      display_text: String(body.display_text || 'View Resume').trim(),
      download_filename: String(body.download_filename || 'Abid-Hasan-Resume.pdf').trim()
    };
    writeYamlSafe(path.join(BASE_DIR, 'content/resume.yml'), resume);
    const summary = buildPortfolio();
    return sendJson(res, 200, { ok: true, resume, summary });
  }

  if (method === 'GET' && pathname === '/api/projects') {
    return sendJson(res, 200, { projects: listProjects() });
  }

  if (method === 'POST' && pathname === '/api/projects') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Project title is required' });
    const dateStr = String(body.date || new Date().toISOString().split('T')[0]).trim();
    const slug = `${slugify(dateStr)}-${slugify(title)}`;
    const filePath = path.join(BASE_DIR, 'content/projects', `${slug}.md`);
    if (fs.existsSync(filePath)) {
      return sendJson(res, 409, { error: 'A project with a matching slug already exists' });
    }
    const content = serializeMarkdownWithFrontmatter({
      title,
      description: String(body.description || ''),
      tech: String(body.tech || ''),
      github_url: String(body.github_url || ''),
      demo_url: String(body.demo_url || ''),
      video_url: String(body.video_url || ''),
      image: String(body.image || './assets/images/projects/project-1.png'),
      category: String(body.category || 'Software').trim(),
      stars: Number(body.stars) || 0,
      forks: Number(body.forks) || 0,
      featured: Boolean(body.featured),
      order: Number(body.order) || 0,
      date: dateStr
    });
    fs.writeFileSync(filePath, content, 'utf8');
    const summary = buildPortfolio();
    return sendJson(res, 201, { ok: true, slug, projects: listProjects(), summary });
  }

  if (pathname.startsWith('/api/projects/')) {
    const slug = decodeURIComponent(pathname.slice('/api/projects/'.length));
    if (!isValidSlug(slug)) return sendJson(res, 400, { error: 'Invalid project slug' });
    const filePath = path.join(BASE_DIR, 'content/projects', `${slug}.md`);

    if (method === 'PUT') {
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: 'Project not found' });
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendJson(res, 400, { error: 'Project title is required' });
      const content = serializeMarkdownWithFrontmatter({
        title,
        description: String(body.description || ''),
        tech: String(body.tech || ''),
        github_url: String(body.github_url || ''),
        demo_url: String(body.demo_url || ''),
        video_url: String(body.video_url || ''),
        image: String(body.image || './assets/images/projects/project-1.png'),
        category: String(body.category || 'Software').trim(),
        stars: Number(body.stars) || 0,
        forks: Number(body.forks) || 0,
        featured: Boolean(body.featured),
        order: Number(body.order) || 0,
        date: String(body.date || '')
      });
      fs.writeFileSync(filePath, content, 'utf8');
      const summary = buildPortfolio();
      return sendJson(res, 200, { ok: true, projects: listProjects(), summary });
    }

    if (method === 'DELETE') {
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: 'Project not found' });
      fs.unlinkSync(filePath);
      const summary = buildPortfolio();
      return sendJson(res, 200, { ok: true, projects: listProjects(), summary });
    }
  }

  if (method === 'GET' && pathname === '/api/blog') {
    return sendJson(res, 200, { posts: listBlogPosts() });
  }

  if (method === 'POST' && pathname === '/api/blog') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Post title is required' });
    const dateStr = String(body.date || new Date().toISOString().split('T')[0]).trim();
    const slug = `${slugify(dateStr)}-${slugify(title)}`;
    const filePath = path.join(BASE_DIR, 'content/blog', `${slug}.md`);
    if (fs.existsSync(filePath)) {
      return sendJson(res, 409, { error: 'A blog post with a matching slug already exists' });
    }
    const content = serializeMarkdownWithFrontmatter(
      {
        title,
        date: dateStr,
        badge: String(body.badge || 'Article'),
        excerpt: String(body.excerpt || ''),
        tags: String(body.tags || ''),
        cover: String(body.cover || '')
      },
      String(body.body || '')
    );
    fs.writeFileSync(filePath, content, 'utf8');
    const summary = buildPortfolio();
    return sendJson(res, 201, { ok: true, slug, posts: listBlogPosts(), summary });
  }

  if (pathname.startsWith('/api/blog/')) {
    const slug = decodeURIComponent(pathname.slice('/api/blog/'.length));
    if (!isValidSlug(slug)) return sendJson(res, 400, { error: 'Invalid post slug' });
    const filePath = path.join(BASE_DIR, 'content/blog', `${slug}.md`);

    if (method === 'PUT') {
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: 'Post not found' });
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendJson(res, 400, { error: 'Post title is required' });
      const content = serializeMarkdownWithFrontmatter(
        {
          title,
          date: String(body.date || new Date().toISOString().split('T')[0]),
          badge: String(body.badge || 'Article'),
          excerpt: String(body.excerpt || ''),
          tags: String(body.tags || ''),
          cover: String(body.cover || '')
        },
        String(body.body || '')
      );
      fs.writeFileSync(filePath, content, 'utf8');
      const summary = buildPortfolio();
      return sendJson(res, 200, { ok: true, posts: listBlogPosts(), summary });
    }

    if (method === 'DELETE') {
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: 'Post not found' });
      fs.unlinkSync(filePath);
      const summary = buildPortfolio();
      return sendJson(res, 200, { ok: true, posts: listBlogPosts(), summary });
    }
  }

  if (method === 'POST' && pathname === '/api/upload') {
    const body = await readJsonBody(req);
    const result = handleUpload(body);
    return sendJson(res, result.status, result.payload);
  }

  if (method === 'GET' && pathname === '/api/media') {
    return sendJson(res, 200, { files: listMediaFiles() });
  }

  if (method === 'DELETE' && pathname === '/api/media') {
    const body = await readJsonBody(req);
    const relPath = String(body.path || '').replace(/^\.\//, '');
    const resolved = path.resolve(BASE_DIR, relPath);
    const allowedRoot = path.resolve(BASE_DIR, 'assets/images');
    if (!resolved.startsWith(allowedRoot + path.sep) || !fs.existsSync(resolved)) {
      return sendJson(res, 400, { error: 'Can only delete existing files under assets/images/' });
    }
    fs.unlinkSync(resolved);
    return sendJson(res, 200, { ok: true, files: listMediaFiles() });
  }

  if (method === 'POST' && pathname === '/api/build') {
    const summary = buildPortfolio();
    return sendJson(res, 200, { ok: true, summary });
  }

  if (method === 'GET' && pathname === '/api/git/status') {
    return execFile('git', ['status', '--short'], { cwd: BASE_DIR }, (err, stdout) => {
      if (err) {
        return sendJson(res, 200, { available: false, changes: [] });
      }
      const changes = stdout
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter(Boolean);
      return sendJson(res, 200, { available: true, changes });
    });
  }

  if (method === 'POST' && pathname === '/api/git/publish') {
    const body = await readJsonBody(req);
    const rawMsg = String(body.message || 'Update portfolio content from Studio')
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 140);
    const commitMsg = rawMsg || 'Update portfolio content from Studio';

    buildPortfolio();

    const runGit = (args) =>
      new Promise((resolve, reject) => {
        execFile('git', args, { cwd: BASE_DIR }, (err, stdout, stderr) => {
          if (err) {
            reject(new Error((stderr || stdout || err.message || 'Git command failed').trim()));
          } else {
            resolve((stdout || stderr || '').trim());
          }
        });
      });

    try {
      await runGit(['add', '--all', '--', 'content', 'assets', 'index.html', 'pages/blogs']);
      let hasStaged = false;
      try {
        await runGit(['diff', '--cached', '--quiet']);
      } catch {
        hasStaged = true;
      }

      if (!hasStaged) {
        return sendJson(res, 200, {
          ok: true,
          pushed: false,
          message: 'No portfolio content changes to publish.'
        });
      }

      const commitOut = await runGit(['commit', '-m', commitMsg]);
      const pushOut = await runGit(['push', 'origin', 'HEAD']);
      return sendJson(res, 200, {
        ok: true,
        pushed: true,
        message: commitMsg,
        output: [commitOut, pushOut].filter(Boolean).join('\n')
      });
    } catch (err) {
      return sendJson(res, 500, { error: `Publish failed: ${err.message}` });
    }
  }

  return sendJson(res, 404, { error: 'API route not found' });
}

function serveStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';
  if (reqPath === '/studio' || reqPath === '/studio/') reqPath = '/studio/index.html';
  if (reqPath === '/admin' || reqPath === '/admin/') reqPath = '/admin/index.html';
  if (reqPath === '/pages/blogs' || reqPath === '/pages/blogs/') reqPath = '/pages/blogs/index.html';

  const cleanRel = reqPath.replace(/^\/+/, '');
  const forbiddenPrefixes = ['.git', '.studio-auth.json', '.env', 'node_modules', 'server.js', 'build.js', 'package.json', 'package-lock.json'];
  if (forbiddenPrefixes.some((p) => cleanRel === p || cleanRel.startsWith(p + '/'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const resolved = path.resolve(BASE_DIR, cleanRel);
  if (resolved !== BASE_DIR && !resolved.startsWith(BASE_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  if (req.method.toUpperCase() === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
      if (urlObj.pathname.startsWith('/api/')) {
        await handleApi(req, res, urlObj);
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method.toUpperCase())) {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }
      serveStatic(req, res, urlObj);
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal Server Error' });
    }
  });
}

if (require.main === module) {
  resetAuthIfRequested();
  const server = createServer();
  server.listen(PORT, HOST, () => {
    const authCfg = ensureQuickToken(readAuthConfig());
    console.log(`Portfolio server running at http://${HOST}:${PORT}`);
    console.log(`Local Studio (authenticated) available at http://${HOST}:${PORT}/studio`);
    if (authCfg?.quickToken) {
      console.log(`Secret Quick-Access Link: http://${HOST}:${PORT}/studio?key=${authCfg.quickToken}`);
    } else {
      console.log(`First-time setup: open http://${HOST}:${PORT}/studio to create your local admin & secret link.`);
    }
  });
}

module.exports = { createServer };
