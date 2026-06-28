// Password hashing + session tokens using only Node's built-in crypto module.
const crypto = require('crypto');
const db = require('./db');

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(expectedHash));
}

async function createUser({ name, email, password }) {
  const existing = await db.findOne('users', (u) => u.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    throw new Error('An account with that email already exists.');
  }
  const { salt, hash } = hashPassword(password);
  const user = {
    id: crypto.randomUUID(),
    name,
    email,
    salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  await db.insert('users', user);
  return user;
}

async function authenticate(email, password) {
  const user = await db.findOne('users', (u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user) return null;
  if (!verifyPassword(password, user.salt, user.passwordHash)) return null;
  return user;
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const session = {
    id: token,
    userId,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  };
  await db.insert('sessions', session);
  return token;
}

async function getSession(token) {
  if (!token) return null;
  const session = await db.findOne('sessions', (s) => s.id === token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() < Date.now()) return null;
  return session;
}

async function getUserById(id) {
  return db.findOne('users', (u) => u.id === id);
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, salt, ...safe } = user;
  return safe;
}

module.exports = {
  createUser,
  authenticate,
  createSession,
  getSession,
  getUserById,
  sanitizeUser,
};
