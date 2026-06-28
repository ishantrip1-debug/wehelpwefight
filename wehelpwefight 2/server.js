// "We help. We fight. We win." — symptom awareness & tracking app.
// Pure Node.js (no npm dependencies) so it runs anywhere with just `node server.js`.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');

const db = require('./lib/db');
const auth = require('./lib/auth');
const rules = require('./lib/rules');
const vitals = require('./lib/vitals');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function sendJSON(res, status, obj, extraHeaders = {}) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2_000_000) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

async function getCurrentUser(req) {
  const cookies = parseCookies(req);
  const session = await auth.getSession(cookies.session);
  if (!session) return null;
  return auth.getUserById(session.userId);
}

function serveStatic(req, res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return send(res, 403, 'Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      return send(res, 404, 'Not found');
    }
    const ext = path.extname(filePath);
    send(res, 200, data, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  });
}

async function handleApi(req, res, pathname, method) {
  // ---- Auth ----
  if (pathname === '/api/signup' && method === 'POST') {
    const { name, email, password } = await readBody(req);
    if (!name || !email || !password || password.length < 8) {
      return sendJSON(res, 400, { error: 'Name, email, and an 8+ character password are required.' });
    }
    try {
      const user = await auth.createUser({ name, email, password });
      const token = await auth.createSession(user.id);
      return sendJSON(res, 200, { user: auth.sanitizeUser(user) }, {
        'Set-Cookie': `session=${token}; HttpOnly; Path=/; Max-Age=1209600; SameSite=Lax`,
      });
    } catch (e) {
      return sendJSON(res, 400, { error: e.message });
    }
  }

  if (pathname === '/api/login' && method === 'POST') {
    const { email, password } = await readBody(req);
    const user = await auth.authenticate(email || '', password || '');
    if (!user) return sendJSON(res, 401, { error: 'Incorrect email or password.' });
    const token = await auth.createSession(user.id);
    return sendJSON(res, 200, { user: auth.sanitizeUser(user) }, {
      'Set-Cookie': `session=${token}; HttpOnly; Path=/; Max-Age=1209600; SameSite=Lax`,
    });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    return sendJSON(res, 200, { ok: true }, {
      'Set-Cookie': 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax',
    });
  }

  // Everything below requires auth
  const user = await getCurrentUser(req);
  if (pathname === '/api/me' && method === 'GET') {
    if (!user) return sendJSON(res, 401, { error: 'Not signed in.' });
    return sendJSON(res, 200, { user: auth.sanitizeUser(user) });
  }

  if (!user) return sendJSON(res, 401, { error: 'Please sign in.' });

  if (pathname === '/api/symptoms' && method === 'GET') {
    return sendJSON(res, 200, {
      symptoms: rules.SYMPTOMS,
      durations: rules.DURATIONS,
      categories: rules.CATEGORIES,
      categoryLabels: rules.CATEGORY_LABELS,
    });
  }

  if (pathname === '/api/logs' && method === 'GET') {
    const logs = (await db.find('logs', (l) => l.userId === user.id)).sort((a, b) => new Date(b.date) - new Date(a.date));
    return sendJSON(res, 200, { logs });
  }

  if (pathname === '/api/logs' && method === 'POST') {
    const body = await readBody(req);
    const date = body.date || new Date().toISOString();
    const symptoms = Array.isArray(body.symptoms) ? body.symptoms : [];
    const notes = typeof body.notes === 'string' ? body.notes.slice(0, 4000) : '';

    const analysis = rules.analyzeEntry({ symptoms, notes });
    const entry = {
      id: crypto.randomUUID(),
      userId: user.id,
      date,
      symptoms,
      notes,
      urgency: analysis.urgency,
      reasons: analysis.reasons,
      createdAt: new Date().toISOString(),
    };
    await db.insert('logs', entry);

    // Recompute trend across recent logs for this user
    const allLogs = await db.find('logs', (l) => l.userId === user.id);
    const trend = rules.analyzeTrend(allLogs);

    return sendJSON(res, 200, { entry, trend });
  }

  if (pathname === '/api/trend' && method === 'GET') {
    const allLogs = await db.find('logs', (l) => l.userId === user.id);
    const trend = rules.analyzeTrend(allLogs);
    return sendJSON(res, 200, { trend });
  }

  // ---- Numeric vitals: blood pressure & blood glucose ----
  if (pathname === '/api/vitals' && method === 'GET') {
    const readings = (await db.find('vitals', (v) => v.userId === user.id)).sort((a, b) => new Date(b.date) - new Date(a.date));
    return sendJSON(res, 200, { readings });
  }

  if (pathname === '/api/vitals' && method === 'POST') {
    const body = await readBody(req);
    const date = body.date || new Date().toISOString();
    const type = body.type; // 'bp' | 'glucose'

    let classification;
    let payload = {};
    if (type === 'bp') {
      classification = vitals.classifyBP(body.systolic, body.diastolic);
      payload = { systolic: Number(body.systolic), diastolic: Number(body.diastolic) };
    } else if (type === 'glucose') {
      classification = vitals.classifyGlucose(body.value, body.context || 'random');
      payload = { value: Number(body.value), context: body.context || 'random' };
    } else {
      return sendJSON(res, 400, { error: 'Unknown vitals type.' });
    }

    const reading = {
      id: crypto.randomUUID(),
      userId: user.id,
      type,
      date,
      ...payload,
      urgency: classification.urgency,
      classificationLabel: classification.label,
      reasons: classification.reasons,
      createdAt: new Date().toISOString(),
    };
    await db.insert('vitals', reading);
    return sendJSON(res, 200, { reading });
  }

  if (pathname === '/api/summary' && method === 'GET') {
    const allLogs = (await db.find('logs', (l) => l.userId === user.id)).sort((a, b) => new Date(a.date) - new Date(b.date));
    const allVitals = (await db.find('vitals', (v) => v.userId === user.id)).sort((a, b) => new Date(a.date) - new Date(b.date));
    const trend = rules.analyzeTrend(allLogs);
    return sendJSON(res, 200, { user: auth.sanitizeUser(user), logs: allLogs, vitals: allVitals, trend });
  }

  return sendJSON(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const parsed = url.parse(req.url);
    const pathname = parsed.pathname;
    const method = req.method;

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, pathname, method);
    }

    if (method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    send(res, 404, 'Not found');
  } catch (err) {
    console.error(err);
    sendJSON(res, 500, { error: 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`We help. We fight. We win. — running at http://localhost:${PORT}`);
});
