// Dependency-free data layer with two interchangeable backends:
//
//  1. Local JSON files under data/ — used automatically when no Upstash env
//     vars are set. Great for running on your own machine.
//  2. Upstash Redis REST API — used automatically when UPSTASH_REDIS_REST_URL
//     and UPSTASH_REDIS_REST_TOKEN are set (e.g. on a host like Render's free
//     tier, whose local filesystem is wiped on every restart/redeploy/spin-down).
//     Talks to Upstash over plain HTTPS using the built-in `fetch`, so this
//     still requires zero npm dependencies.
//
// Every function here returns a Promise so callers don't need to know which
// backend is active. See README.md for how to set up the free Upstash database.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const USE_REDIS = Boolean(UPSTASH_URL && UPSTASH_TOKEN);

// ---- Local JSON-file backend ----
function filePath(name) {
  return path.join(DATA_DIR, `${name}.json`);
}

function ensureFile(name) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const fp = filePath(name);
  if (!fs.existsSync(fp)) fs.writeFileSync(fp, '[]', 'utf8');
  return fp;
}

function readAllLocal(name) {
  const fp = ensureFile(name);
  const raw = fs.readFileSync(fp, 'utf8');
  try {
    return JSON.parse(raw || '[]');
  } catch {
    return [];
  }
}

function writeAllLocal(name, records) {
  const fp = ensureFile(name);
  fs.writeFileSync(fp, JSON.stringify(records, null, 2), 'utf8');
}

// ---- Upstash Redis REST backend ----
async function readAllRedis(name) {
  const res = await fetch(`${UPSTASH_URL}/get/wehelpwefight:${name}`, {
    headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` },
  });
  if (!res.ok) throw new Error(`Upstash read failed (${res.status}) for ${name}`);
  const data = await res.json();
  if (!data.result) return [];
  try {
    return JSON.parse(data.result);
  } catch {
    return [];
  }
}

async function writeAllRedis(name, records) {
  const res = await fetch(`${UPSTASH_URL}/set/wehelpwefight:${name}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${UPSTASH_TOKEN}`, 'Content-Type': 'text/plain' },
    body: JSON.stringify(records),
  });
  if (!res.ok) throw new Error(`Upstash write failed (${res.status}) for ${name}`);
}

async function readAll(name) {
  return USE_REDIS ? readAllRedis(name) : readAllLocal(name);
}

async function writeAll(name, records) {
  return USE_REDIS ? writeAllRedis(name, records) : writeAllLocal(name, records);
}

// Per-collection write queue so concurrent requests don't clobber each other.
// Works the same way regardless of which backend is active.
const queues = new Map();
function withLock(name, fn) {
  const prev = queues.get(name) || Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(name, next.catch(() => {}));
  return next;
}

function insert(name, record) {
  return withLock(name, async () => {
    const records = await readAll(name);
    records.push(record);
    await writeAll(name, records);
    return record;
  });
}

function update(name, id, patch) {
  return withLock(name, async () => {
    const records = await readAll(name);
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    records[idx] = { ...records[idx], ...patch };
    await writeAll(name, records);
    return records[idx];
  });
}

async function find(name, predicate) {
  const records = await readAll(name);
  return records.filter(predicate);
}

async function findOne(name, predicate) {
  const records = await readAll(name);
  return records.find(predicate) || null;
}

module.exports = { readAll, writeAll, insert, update, find, findOne, USE_REDIS };
