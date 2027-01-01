import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, 'data');
export const CURRICULUM_PATH = path.join(DATA_DIR, 'curriculum.json');
export const LEGACY_STATE_PATH = path.join(DATA_DIR, 'user-state.json');
export const USERS_DIR = path.join(DATA_DIR, 'users');
export const AUTH_PATH = path.join(DATA_DIR, 'auth.json');

const LEGACY_BLOB_PATH = 'big-o/user-state.json';
const AUTH_BLOB_PATH = 'big-o/auth.json';
const userBlobPath = (userId) => `big-o/users/${userId}.json`;
const userLocalPath = (userId) => path.join(USERS_DIR, `${userId}.json`);
const userRowId = (userId) => `user:${userId}`;

let _sql = null;
let _schemaReady = false;

export function storageMode() {
  if (process.env.DATABASE_URL) return 'postgres';
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return 'vercel-blob';
  return 'local-file';
}

function getSql() {
  if (!_sql) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
    _sql = neon(process.env.DATABASE_URL);
  }
  return _sql;
}

async function ensureSchema() {
  if (_schemaReady) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS app_state (
      id TEXT PRIMARY KEY,
      state JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  _schemaReady = true;
}

// ---------- Low-level JSON object read/write helpers ----------

async function readBlobJson(blobPath) {
  const res = await blobGet(blobPath, { access: 'private', useCache: false });
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  const text = await new Response(res.stream).text();
  return JSON.parse(text);
}

async function writeBlobJson(blobPath, data) {
  await blobPut(blobPath, JSON.stringify(data), {
    access: 'private',
    contentType: 'application/json',
    allowOverwrite: true,
    addRandomSuffix: false,
  });
}

function readLocalJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeLocalJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

// ---------- Curriculum ----------

export function loadCurriculum() {
  const raw = fs.readFileSync(CURRICULUM_PATH, 'utf8');
  return JSON.parse(raw);
}

// ---------- Dates & default state ----------

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(days, baseDateStr) {
  const base = baseDateStr ? new Date(`${baseDateStr}T12:00:00`) : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function defaultState() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    handles: { leetcode: '', codeforces: '' },
    theme: 'dark',
    dailyGoal: 3,
    lastSelectedLecture: 1,
    lectures: {},
    problems: {},
    activity: {},
    sync: { leetcode: null, codeforces: null },
  };
}

function normalizeState(parsed) {
  const base = defaultState();
  return {
    ...base,
    ...(parsed || {}),
    handles: { ...base.handles, ...(parsed?.handles || {}) },
    lectures: parsed?.lectures || {},
    problems: parsed?.problems || {},
    activity: parsed?.activity || {},
    sync: { ...base.sync, ...(parsed?.sync || {}) },
  };
}

// ---------- Auth Registry (Users + Session Secret) ----------

function defaultAuthDb() {
  return {
    version: 1,
    secret: crypto.randomBytes(32).toString('hex'),
    legacyMigratedTo: null,
    users: {},
  };
}

export async function readAuthDb() {
  const mode = storageMode();
  let db = null;
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`SELECT state FROM app_state WHERE id = ${'__auth__'} LIMIT 1`;
    db = rows.length ? rows[0].state : null;
  } else if (mode === 'vercel-blob') {
    db = await readBlobJson(AUTH_BLOB_PATH);
  } else {
    db = readLocalJson(AUTH_PATH);
  }

  if (!db || typeof db !== 'object' || !db.secret) {
    const init = defaultAuthDb();
    await writeAuthDb(init);
    return init;
  }
  if (!db.users || typeof db.users !== 'object') db.users = {};
  return db;
}

export async function writeAuthDb(db) {
  const mode = storageMode();
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    await sql`
      INSERT INTO app_state (id, state, updated_at)
      VALUES (${'__auth__'}, ${JSON.stringify(db)}::jsonb, NOW())
      ON CONFLICT (id)
      DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
    `;
    return;
  }
  if (mode === 'vercel-blob') {
    await writeBlobJson(AUTH_BLOB_PATH, db);
    return;
  }
  writeLocalJson(AUTH_PATH, db);
}

// ---------- Legacy single-user state lookup (for lossless migration) ----------

export async function readLegacyState() {
  const mode = storageMode();
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`SELECT state FROM app_state WHERE id = ${'primary'} LIMIT 1`;
    return rows.length ? normalizeState(rows[0].state) : null;
  }
  if (mode === 'vercel-blob') {
    const data = await readBlobJson(LEGACY_BLOB_PATH);
    return data ? normalizeState(data) : null;
  }
  const data = readLocalJson(LEGACY_STATE_PATH);
  return data ? normalizeState(data) : null;
}

// ---------- Per-user state read / write ----------

export async function readUserState(userId) {
  const mode = storageMode();
  let data = null;
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`SELECT state FROM app_state WHERE id = ${userRowId(userId)} LIMIT 1`;
    data = rows.length ? rows[0].state : null;
  } else if (mode === 'vercel-blob') {
    data = await readBlobJson(userBlobPath(userId));
  } else {
    data = readLocalJson(userLocalPath(userId));
  }

  if (!data) {
    const init = defaultState();
    await writeUserState(userId, init);
    return init;
  }
  return normalizeState(data);
}

export async function writeUserState(userId, state) {
  state.updatedAt = new Date().toISOString();
  const mode = storageMode();
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    await sql`
      INSERT INTO app_state (id, state, updated_at)
      VALUES (${userRowId(userId)}, ${JSON.stringify(state)}::jsonb, NOW())
      ON CONFLICT (id)
      DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
    `;
    return;
  }
  if (mode === 'vercel-blob') {
    await writeBlobJson(userBlobPath(userId), state);
    return;
  }
  writeLocalJson(userLocalPath(userId), state);
}

// ---------- Password Hashing & Signed Sessions ----------

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function validateUsername(username) {
  return /^[a-z0-9_-]{3,24}$/.test(username);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getSigningSecret(authDb) {
  return process.env.SESSION_SECRET || authDb.secret;
}

export function signSessionToken(userId, authDb) {
  const exp = Date.now() + 400 * 24 * 60 * 60 * 1000; // 400 days (browser max persistent session)
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret(authDb))
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, authDb) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getSigningSecret(authDb))
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return { uid: parsed.uid, exp: parsed.exp };
  } catch {
    return null;
  }
}

// ---------- Activity & SM-2 ----------

export function bumpActivity(state, field, dateKey = todayISO(), amount = 1) {
  if (!state.activity[dateKey]) {
    state.activity[dateKey] = { lectures: 0, problems: 0, reviews: 0 };
  }
  state.activity[dateKey][field] = Math.max(0, (state.activity[dateKey][field] || 0) + amount);
}

export function computeNextRevision(prev, quality) {
  const prevReps = prev?.reps ?? 0;
  const prevInterval = prev?.interval ?? 0;
  const prevEase = prev?.ease ?? 2.5;

  let reps = prevReps;
  let interval = prevInterval;
  let ease = prevEase;

  switch (quality) {
    case 'again':
      reps = 0;
      interval = 1;
      ease = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
      break;
    case 'hard':
      interval = prevReps === 0 ? 1 : Math.max(2, Math.round(prevInterval * 1.2));
      reps = prevReps + 1;
      ease = Math.max(1.3, Number((prevEase - 0.15).toFixed(2)));
      break;
    case 'easy':
      interval = prevReps === 0 ? 4 : Math.max(4, Math.round(prevInterval * prevEase * 1.3));
      reps = prevReps + 1;
      ease = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
      break;
    case 'good':
    default:
      if (prevReps === 0) interval = 1;
      else if (prevReps === 1) interval = 3;
      else interval = Math.max(4, Math.round(prevInterval * prevEase));
      reps = prevReps + 1;
      ease = prevEase;
      break;
  }

  return {
    reps,
    interval,
    ease,
    dueAt: addDaysISO(interval),
    lastReviewedAt: new Date().toISOString(),
  };
}
