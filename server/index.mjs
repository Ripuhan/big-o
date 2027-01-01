import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addDaysISO,
  bumpActivity,
  computeNextRevision,
  defaultState,
  hashPassword,
  loadCurriculum,
  normalizeUsername,
  readAuthDb,
  readLegacyState,
  readUserState,
  signSessionToken,
  storageMode,
  todayISO,
  validateUsername,
  verifyPassword,
  verifySessionToken,
  writeAuthDb,
  writeUserState,
} from './store.mjs';
import { syncCodeforces, syncLeetCode } from './sync.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
const COOKIE_NAME = 'bigo_session';
const SESSION_MAX_AGE_SEC = 400 * 24 * 60 * 60; // 400 days (browser maximum)
const SLIDING_REFRESH_MS = 350 * 24 * 60 * 60 * 1000; // renew if <350 days left

const curriculum = loadCurriculum();
const problemById = new Map();
const lcSlugs = new Set();
const lcByFrontendId = new Map();
const cfIds = new Set();

for (const lec of curriculum.lectures) {
  for (const p of lec.problems) {
    if (!problemById.has(p.id)) {
      problemById.set(p.id, p);
    }
    if (p.platform === 'leetcode') {
      lcSlugs.add(p.slug);
      lcByFrontendId.set(String(p.externalId), p.id);
    } else if (p.platform === 'codeforces') {
      cfIds.add(p.id);
    }
  }
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isSecureRequest(req) {
  return Boolean(process.env.VERCEL || req.secure || req.headers['x-forwarded-proto'] === 'https');
}

function setSessionCookie(req, res, token) {
  const expires = new Date(Date.now() + SESSION_MAX_AGE_SEC * 1000).toUTCString();
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
    `Expires=${expires}`,
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName || u.username,
    createdAt: u.createdAt,
  };
}

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function extractSessionToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[COOKIE_NAME] || null;
}

async function resolveSession(req, res) {
  const token = extractSessionToken(req);
  if (!token) return null;
  const authDb = await readAuthDb();
  const verified = verifySessionToken(token, authDb);
  if (!verified) return null;
  const user = authDb.users[verified.uid];
  if (!user) return null;

  // Sliding device persistence: quietly extend session cookie when <350d remain
  let refreshedToken = null;
  if (res && verified.exp - Date.now() < SLIDING_REFRESH_MS) {
    refreshedToken = signSessionToken(user.id, authDb);
    setSessionCookie(req, res, refreshedToken);
  }
  return { user, authDb, refreshedToken };
}

const requireAuth = wrap(async (req, res, next) => {
  const session = await resolveSession(req, res);
  if (!session) {
    return res.status(401).json({ error: 'Sign in required' });
  }
  req.userId = session.user.id;
  req.authUser = session.user;
  next();
});

// ---------- Public endpoints ----------

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    lectures: curriculum.lectures.length,
    uniqueProblems: problemById.size,
    storage: storageMode(),
  });
});

app.get('/api/curriculum', (_req, res) => {
  res.json(curriculum);
});

app.get(
  '/api/auth/me',
  wrap(async (req, res) => {
    const session = await resolveSession(req, res);
    if (!session) return res.json({ user: null });
    res.json({
      user: publicUser(session.user),
      ...(session.refreshedToken ? { token: session.refreshedToken } : {}),
    });
  }),
);

app.post(
  '/api/auth/register',
  wrap(async (req, res) => {
    const rawUsername = String(req.body?.username || '').trim();
    const username = normalizeUsername(rawUsername);
    const password = String(req.body?.password || '');

    if (!validateUsername(username)) {
      return res.status(400).json({
        error: 'Username must be 3–24 characters using letters, numbers, underscores, or hyphens.',
      });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'Password is too long.' });
    }

    const authDb = await readAuthDb();
    if (authDb.users[username]) {
      return res.status(409).json({ error: 'That username is already taken. Try signing in instead.' });
    }

    const user = {
      id: username,
      username,
      displayName: rawUsername || username,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    authDb.users[username] = user;

    // Lossless owner migration: if legacy single-user state matches this username's saved LC/CF handle,
    // copy it into this account's isolated store (keeping the legacy copy untouched as a backup).
    let migratedLegacy = false;
    if (!authDb.legacyMigratedTo) {
      const legacy = await readLegacyState();
      if (legacy) {
        const legacyLc = normalizeUsername(legacy.handles?.leetcode || '');
        const legacyCf = normalizeUsername(legacy.handles?.codeforces || '');
        const hasProgress =
          Object.keys(legacy.lectures || {}).length > 0 ||
          Object.keys(legacy.problems || {}).length > 0 ||
          Boolean(legacyLc || legacyCf);
        const matchesOwner =
          hasProgress && (username === legacyLc || username === legacyCf || (!legacyLc && !legacyCf));
        if (matchesOwner) {
          await writeUserState(username, legacy);
          authDb.legacyMigratedTo = username;
          migratedLegacy = true;
        }
      }
    }

    if (!migratedLegacy) {
      await writeUserState(username, defaultState());
    }

    await writeAuthDb(authDb);
    const token = signSessionToken(username, authDb);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: publicUser(user), migratedLegacy, token });
  }),
);

app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const username = normalizeUsername(req.body?.username || '');
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Enter both username and password.' });
    }

    const authDb = await readAuthDb();
    const user = authDb.users[username];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = signSessionToken(user.id, authDb);
    setSessionCookie(req, res, token);
    res.json({ user: publicUser(user), token });
  }),
);

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// ---------- Protected per-user endpoints ----------

app.get(
  '/api/state',
  requireAuth,
  wrap(async (req, res) => {
    const state = await readUserState(req.userId);
    res.json(state);
  }),
);

app.patch(
  '/api/settings',
  requireAuth,
  wrap(async (req, res) => {
    const state = await readUserState(req.userId);
    const { handles, theme, dailyGoal, lastSelectedLecture } = req.body || {};
    if (handles && typeof handles === 'object') {
      if (typeof handles.leetcode === 'string') state.handles.leetcode = handles.leetcode.trim();
      if (typeof handles.codeforces === 'string') state.handles.codeforces = handles.codeforces.trim();
    }
    if (theme === 'dark' || theme === 'light') {
      state.theme = theme;
    }
    if (typeof dailyGoal === 'number' && dailyGoal >= 1 && dailyGoal <= 50) {
      state.dailyGoal = Math.round(dailyGoal);
    }
    if (
      typeof lastSelectedLecture === 'number' &&
      lastSelectedLecture >= 1 &&
      lastSelectedLecture <= curriculum.lectures.length
    ) {
      state.lastSelectedLecture = Math.round(lastSelectedLecture);
    }
    await writeUserState(req.userId, state);
    res.json(state);
  }),
);

app.patch(
  '/api/lectures/:order',
  requireAuth,
  wrap(async (req, res) => {
    const order = String(req.params.order);
    const num = Number(order);
    if (!Number.isInteger(num) || num < 1 || num > curriculum.lectures.length) {
      return res.status(400).json({ error: 'Invalid lecture order' });
    }
    const state = await readUserState(req.userId);
    const prev = state.lectures[order] || {
      watched: false,
      watchedAt: null,
      bookmarked: false,
      notes: '',
      timestamps: [],
    };
    const body = req.body || {};
    const next = { ...prev };

    if (typeof body.watched === 'boolean') {
      if (body.watched && !prev.watched) {
        next.watchedAt = new Date().toISOString();
        bumpActivity(state, 'lectures', todayISO(), 1);
      } else if (!body.watched && prev.watched) {
        next.watchedAt = null;
      }
      next.watched = body.watched;
    }
    if (typeof body.bookmarked === 'boolean') {
      next.bookmarked = body.bookmarked;
    }
    if (typeof body.notes === 'string') {
      next.notes = body.notes;
    }
    if (Array.isArray(body.timestamps)) {
      next.timestamps = body.timestamps
        .filter((t) => t && typeof t.label === 'string' && typeof t.seconds === 'number')
        .map((t) => ({
          id: String(t.id || Date.now()),
          label: t.label.trim().slice(0, 140),
          seconds: Math.max(0, Math.floor(t.seconds)),
        }));
    }

    state.lectures[order] = next;
    await writeUserState(req.userId, state);
    res.json({ lecture: next, activity: state.activity, updatedAt: state.updatedAt });
  }),
);

app.patch(
  '/api/problems/:id',
  requireAuth,
  wrap(async (req, res) => {
    const id = String(req.params.id);
    if (!problemById.has(id)) {
      return res.status(404).json({ error: 'Problem not found in curriculum' });
    }
    const state = await readUserState(req.userId);
    const prev = state.problems[id] || {
      status: 'todo',
      source: 'manual',
      bookmarked: false,
      solvedAt: null,
      lastAttemptedAt: null,
      note: '',
      revision: { reps: 0, interval: 0, ease: 2.5, dueAt: null, lastReviewedAt: null },
    };
    const body = req.body || {};
    const next = {
      ...prev,
      revision: { ...(prev.revision || { reps: 0, interval: 0, ease: 2.5, dueAt: null, lastReviewedAt: null }) },
    };

    if (['todo', 'attempted', 'solved', 'revise'].includes(body.status)) {
      const wasSolved = prev.status === 'solved';
      next.status = body.status;
      next.source = body.source || 'manual';
      if (body.status === 'solved' && !wasSolved) {
        next.solvedAt = new Date().toISOString();
        bumpActivity(state, 'problems', todayISO(), 1);
        if (!next.revision.dueAt) {
          next.revision = { reps: 1, interval: 3, ease: 2.5, dueAt: addDaysISO(3), lastReviewedAt: next.solvedAt };
        }
      } else if (body.status === 'attempted') {
        next.lastAttemptedAt = new Date().toISOString();
      } else if (body.status === 'revise') {
        next.revision.dueAt = todayISO();
      } else if (body.status === 'todo') {
        next.solvedAt = null;
      }
    }
    if (typeof body.bookmarked === 'boolean') {
      next.bookmarked = body.bookmarked;
    }
    if (typeof body.note === 'string') {
      next.note = body.note;
    }

    state.problems[id] = next;
    await writeUserState(req.userId, state);
    res.json({ problem: next, activity: state.activity, updatedAt: state.updatedAt });
  }),
);

app.post(
  '/api/problems/:id/review',
  requireAuth,
  wrap(async (req, res) => {
    const id = String(req.params.id);
    if (!problemById.has(id)) {
      return res.status(404).json({ error: 'Problem not found in curriculum' });
    }
    const quality = req.body?.quality || 'good';
    if (!['again', 'hard', 'good', 'easy'].includes(quality)) {
      return res.status(400).json({ error: 'Invalid quality rating' });
    }
    const state = await readUserState(req.userId);
    const prev = state.problems[id] || {
      status: 'solved',
      source: 'manual',
      bookmarked: false,
      solvedAt: new Date().toISOString(),
      lastAttemptedAt: null,
      note: '',
      revision: { reps: 0, interval: 0, ease: 2.5, dueAt: null, lastReviewedAt: null },
    };
    const nextRevision = computeNextRevision(prev.revision, quality);
    const next = {
      ...prev,
      status: quality === 'again' ? 'revise' : 'solved',
      solvedAt: prev.solvedAt || new Date().toISOString(),
      revision: nextRevision,
    };
    bumpActivity(state, 'reviews', todayISO(), 1);
    state.problems[id] = next;
    await writeUserState(req.userId, state);
    res.json({ problem: next, activity: state.activity, updatedAt: state.updatedAt });
  }),
);

app.post(
  '/api/sync',
  requireAuth,
  wrap(async (req, res) => {
    const state = await readUserState(req.userId);
    const lcHandle = typeof req.body?.leetcode === 'string' ? req.body.leetcode.trim() : state.handles.leetcode;
    const cfHandle = typeof req.body?.codeforces === 'string' ? req.body.codeforces.trim() : state.handles.codeforces;

    if (typeof req.body?.leetcode === 'string') state.handles.leetcode = lcHandle;
    if (typeof req.body?.codeforces === 'string') state.handles.codeforces = cfHandle;

    const report = { leetcode: null, codeforces: null, newlySolved: [] };

    const tasks = [];
    if (cfHandle) {
      tasks.push(
        syncCodeforces(cfHandle, cfIds)
          .then(({ snapshot, curriculumSolved, curriculumAttempted }) => {
            let matched = 0;
            for (const [id, iso] of Object.entries(curriculumSolved)) {
              const existing = state.problems[id];
              if (!existing || (existing.status !== 'solved' && existing.status !== 'revise')) {
                state.problems[id] = {
                  status: 'solved',
                  source: 'codeforces',
                  bookmarked: existing?.bookmarked || false,
                  solvedAt: iso,
                  lastAttemptedAt: existing?.lastAttemptedAt || iso,
                  note: existing?.note || '',
                  revision: existing?.revision?.dueAt
                    ? existing.revision
                    : { reps: 1, interval: 3, ease: 2.5, dueAt: addDaysISO(3), lastReviewedAt: iso },
                };
                report.newlySolved.push(id);
              }
              matched += 1;
            }
            for (const id of curriculumAttempted) {
              const existing = state.problems[id];
              if (!existing || existing.status === 'todo') {
                state.problems[id] = {
                  status: 'attempted',
                  source: 'codeforces',
                  bookmarked: existing?.bookmarked || false,
                  solvedAt: null,
                  lastAttemptedAt: new Date().toISOString(),
                  note: existing?.note || '',
                  revision: existing?.revision || { reps: 0, interval: 0, ease: 2.5, dueAt: null, lastReviewedAt: null },
                };
              }
            }
            snapshot.curriculumMatchedSolved = matched;
            state.sync.codeforces = snapshot;
            report.codeforces = { ok: true, matchedSolved: matched, totalSolved: snapshot.totalSolved };
          })
          .catch((err) => {
            report.codeforces = { ok: false, error: err.message || 'Codeforces sync failed' };
          }),
      );
    }

    if (lcHandle) {
      tasks.push(
        syncLeetCode(lcHandle, lcSlugs)
          .then(({ snapshot, curriculumSolved }) => {
            let matched = 0;
            for (const [id, iso] of Object.entries(curriculumSolved)) {
              const existing = state.problems[id];
              if (!existing || (existing.status !== 'solved' && existing.status !== 'revise')) {
                state.problems[id] = {
                  status: 'solved',
                  source: 'leetcode',
                  bookmarked: existing?.bookmarked || false,
                  solvedAt: iso,
                  lastAttemptedAt: existing?.lastAttemptedAt || iso,
                  note: existing?.note || '',
                  revision: existing?.revision?.dueAt
                    ? existing.revision
                    : { reps: 1, interval: 3, ease: 2.5, dueAt: addDaysISO(3), lastReviewedAt: iso },
                };
                report.newlySolved.push(id);
              }
              matched += 1;
            }
            const totalCurriculumLcSolved = Object.entries(state.problems).filter(
              ([id, p]) => id.startsWith('lc-') && (p.status === 'solved' || p.status === 'revise'),
            ).length;
            snapshot.curriculumMatchedSolved = totalCurriculumLcSolved;
            snapshot.recentMatchedThisSync = matched;
            state.sync.leetcode = snapshot;
            report.leetcode = {
              ok: true,
              recentMatched: matched,
              totalCurriculumSolved: totalCurriculumLcSolved,
              totalSolved: snapshot.solved.all,
            };
          })
          .catch((err) => {
            report.leetcode = { ok: false, error: err.message || 'LeetCode sync failed' };
          }),
      );
    }

    await Promise.all(tasks);
    await writeUserState(req.userId, state);
    res.json({ report, state });
  }),
);

app.post(
  '/api/import/leetcode',
  requireAuth,
  wrap(async (req, res) => {
    const state = await readUserState(req.userId);
    const text = String(req.body?.text || '');
    const tokens = text
      .split(/[\s,;\n\r]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const matched = [];
    for (const raw of tokens) {
      let id = null;
      const urlMatch = raw.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
      if (urlMatch) {
        const slug = urlMatch[1].toLowerCase();
        if (lcSlugs.has(slug)) id = `lc-${slug}`;
      } else if (lcSlugs.has(raw.toLowerCase())) {
        id = `lc-${raw.toLowerCase()}`;
      } else {
        const numMatch = raw.replace(/^[#.]/, '');
        if (lcByFrontendId.has(numMatch)) id = lcByFrontendId.get(numMatch);
      }

      if (id && !matched.includes(id)) {
        const existing = state.problems[id];
        if (!existing || existing.status !== 'solved') {
          state.problems[id] = {
            status: 'solved',
            source: 'leetcode',
            bookmarked: existing?.bookmarked || false,
            solvedAt: existing?.solvedAt || new Date().toISOString(),
            lastAttemptedAt: existing?.lastAttemptedAt || new Date().toISOString(),
            note: existing?.note || '',
            revision: existing?.revision?.dueAt
              ? existing.revision
              : { reps: 1, interval: 3, ease: 2.5, dueAt: addDaysISO(3), lastReviewedAt: new Date().toISOString() },
          };
        }
        matched.push(id);
      }
    }
    await writeUserState(req.userId, state);
    res.json({ matchedCount: matched.length, matched, state });
  }),
);

app.get(
  '/api/export',
  requireAuth,
  wrap(async (req, res) => {
    const state = await readUserState(req.userId);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="big-o-${req.userId}-backup.json"`);
    res.send(JSON.stringify(state, null, 2));
  }),
);

app.post(
  '/api/import',
  requireAuth,
  wrap(async (req, res) => {
    const incoming = req.body;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ error: 'Invalid backup payload' });
    }
    const base = defaultState();
    const state = {
      ...base,
      ...incoming,
      handles: { ...base.handles, ...(incoming.handles || {}) },
      lectures: incoming.lectures || {},
      problems: incoming.problems || {},
      activity: incoming.activity || {},
      sync: { ...base.sync, ...(incoming.sync || {}) },
    };
    await writeUserState(req.userId, state);
    res.json(state);
  }),
);

if (!process.env.VERCEL && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('API error:', err);
  res.status(500).json({ error: err?.message || 'Internal server error' });
});

if (!process.env.VERCEL) {
  const PORT = Number(process.env.PORT || 3001);
  app.listen(PORT, () => {
    console.log(
      `big-O API listening on http://localhost:${PORT} (${curriculum.lectures.length} lectures, ${problemById.size} unique problems, storage=${storageMode()})`,
    );
  });
}

export default app;
