import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addDaysISO,
  bumpActivity,
  computeNextRevision,
  defaultState,
  loadCurriculum,
  readState,
  storageMode,
  todayISO,
  writeState,
} from './store.mjs';
import { syncCodeforces, syncLeetCode } from './sync.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');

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

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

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
  '/api/state',
  wrap(async (_req, res) => {
    const state = await readState();
    res.json(state);
  }),
);

app.patch(
  '/api/settings',
  wrap(async (req, res) => {
    const state = await readState();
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
    await writeState(state);
    res.json(state);
  }),
);

app.patch(
  '/api/lectures/:order',
  wrap(async (req, res) => {
    const order = String(req.params.order);
    const num = Number(order);
    if (!Number.isInteger(num) || num < 1 || num > curriculum.lectures.length) {
      return res.status(400).json({ error: 'Invalid lecture order' });
    }
    const state = await readState();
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
    await writeState(state);
    res.json({ lecture: next, activity: state.activity });
  }),
);

app.patch(
  '/api/problems/:id',
  wrap(async (req, res) => {
    const id = String(req.params.id);
    if (!problemById.has(id)) {
      return res.status(404).json({ error: 'Problem not found in curriculum' });
    }
    const state = await readState();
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
    await writeState(state);
    res.json({ problem: next, activity: state.activity });
  }),
);

app.post(
  '/api/problems/:id/review',
  wrap(async (req, res) => {
    const id = String(req.params.id);
    if (!problemById.has(id)) {
      return res.status(404).json({ error: 'Problem not found in curriculum' });
    }
    const quality = req.body?.quality || 'good';
    if (!['again', 'hard', 'good', 'easy'].includes(quality)) {
      return res.status(400).json({ error: 'Invalid quality rating' });
    }
    const state = await readState();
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
    await writeState(state);
    res.json({ problem: next, activity: state.activity });
  }),
);

app.post(
  '/api/sync',
  wrap(async (req, res) => {
    const state = await readState();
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
    await writeState(state);
    res.json({ report, state });
  }),
);

app.post(
  '/api/import/leetcode',
  wrap(async (req, res) => {
    const state = await readState();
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
    await writeState(state);
    res.json({ matchedCount: matched.length, matched, state });
  }),
);

app.get(
  '/api/export',
  wrap(async (_req, res) => {
    const state = await readState();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="big-o-dsa-backup.json"');
    res.send(JSON.stringify(state, null, 2));
  }),
);

app.post(
  '/api/import',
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
    await writeState(state);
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
