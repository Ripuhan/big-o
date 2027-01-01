import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, 'data');
export const CURRICULUM_PATH = path.join(DATA_DIR, 'curriculum.json');
export const STATE_PATH = path.join(DATA_DIR, 'user-state.json');

const BLOB_PATH = 'big-o/user-state.json';
const STATE_ROW_ID = 'primary';
let _sql = null;
let _schemaReady = false;

export function storageMode() {
  if (process.env.DATABASE_URL) return 'postgres';
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return 'vercel-blob';
  return 'local-file';
}

export function hasCloudDb() {
  return storageMode() !== 'local-file';
}

function getSql() {
  if (!_sql) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not configured');
    }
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

export function loadCurriculum() {
  const raw = fs.readFileSync(CURRICULUM_PATH, 'utf8');
  return JSON.parse(raw);
}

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
    handles: {
      leetcode: '',
      codeforces: '',
    },
    theme: 'dark',
    dailyGoal: 3,
    lastSelectedLecture: 1,
    lectures: {},
    problems: {},
    activity: {},
    sync: {
      leetcode: null,
      codeforces: null,
    },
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

function loadLocalState() {
  try {
    if (!fs.existsSync(STATE_PATH)) {
      const init = defaultState();
      saveLocalState(init);
      return init;
    }
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    return normalizeState(parsed);
  } catch (err) {
    console.error('Failed to load local user state, returning defaults:', err);
    return defaultState();
  }
}

function saveLocalState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, STATE_PATH);
}

export async function readState() {
  const mode = storageMode();
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`SELECT state FROM app_state WHERE id = ${STATE_ROW_ID} LIMIT 1`;
    if (!rows.length) {
      const init = defaultState();
      await writeState(init);
      return init;
    }
    return normalizeState(rows[0].state);
  }
  if (mode === 'vercel-blob') {
    const res = await blobGet(BLOB_PATH, { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) {
      const init = defaultState();
      await writeState(init);
      return init;
    }
    const text = await new Response(res.stream).text();
    return normalizeState(JSON.parse(text));
  }
  return loadLocalState();
}

export async function writeState(state) {
  state.updatedAt = new Date().toISOString();
  const mode = storageMode();
  if (mode === 'postgres') {
    await ensureSchema();
    const sql = getSql();
    await sql`
      INSERT INTO app_state (id, state, updated_at)
      VALUES (${STATE_ROW_ID}, ${JSON.stringify(state)}::jsonb, NOW())
      ON CONFLICT (id)
      DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
    `;
    return;
  }
  if (mode === 'vercel-blob') {
    await blobPut(BLOB_PATH, JSON.stringify(state), {
      access: 'private',
      contentType: 'application/json',
      allowOverwrite: true,
      addRandomSuffix: false,
    });
    return;
  }
  saveLocalState(state);
}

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
