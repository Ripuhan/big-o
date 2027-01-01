function epochSecToDateISO(sec) {
  const d = new Date(sec * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeStreaks(calendar) {
  const days = Object.entries(calendar)
    .filter(([, count]) => count > 0)
    .map(([date]) => date)
    .sort();
  if (days.length === 0) return { currentStreak: 0, maxStreak: 0, totalActiveDays: 0 };

  let maxStreak = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    const prev = new Date(`${days[i - 1]}T12:00:00`);
    const curr = new Date(`${days[i]}T12:00:00`);
    const diff = Math.round((curr - prev) / 86400000);
    if (diff === 1) {
      run += 1;
      if (run > maxStreak) maxStreak = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  const today = epochSecToDateISO(Math.floor(Date.now() / 1000));
  const yesterday = epochSecToDateISO(Math.floor(Date.now() / 1000) - 86400);
  const set = new Set(days);
  let cursor = set.has(today) ? today : set.has(yesterday) ? yesterday : null;
  let currentStreak = 0;
  if (cursor) {
    let dt = new Date(`${cursor}T12:00:00`);
    while (true) {
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      if (!set.has(iso)) break;
      currentStreak += 1;
      dt.setDate(dt.getDate() - 1);
    }
  }

  return { currentStreak, maxStreak, totalActiveDays: days.length };
}

async function fetchJson(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function syncCodeforces(rawHandle, curriculumCfIds) {
  const handle = rawHandle.trim();
  if (!handle) throw new Error('Codeforces handle is empty');

  const enc = encodeURIComponent(handle);
  const headers = { 'User-Agent': 'big-O-DSA-Tracker/1.0' };

  const [infoResp, statusResp, ratingResp] = await Promise.all([
    fetchJson(`https://codeforces.com/api/user.info?handles=${enc}`, { headers }),
    fetchJson(`https://codeforces.com/api/user.status?handle=${enc}&from=1&count=10000`, { headers }),
    fetchJson(`https://codeforces.com/api/user.rating?handle=${enc}`, { headers }).catch(() => ({ status: 'OK', result: [] })),
  ]);

  if (infoResp.status !== 'OK' || !infoResp.result?.length) {
    throw new Error(infoResp.comment || `Codeforces user "${handle}" not found`);
  }
  if (statusResp.status !== 'OK') {
    throw new Error(statusResp.comment || `Could not fetch submissions for "${handle}"`);
  }

  const u = infoResp.result[0];
  const submissions = statusResp.result || [];

  const allSolvedMap = new Map();
  const curriculumSolved = {}; // id -> earliest/latest ISO timestamp
  const curriculumAttempted = new Set();
  const calendar = {};
  const tagCounts = {};
  const ratingBuckets = { '<1000': 0, '1000-1199': 0, '1200-1399': 0, '1400-1599': 0, '1600+': 0, unrated: 0 };

  for (const sub of submissions) {
    const prob = sub.problem || {};
    const cid = prob.contestId;
    const idx = prob.index;
    const dateKey = epochSecToDateISO(sub.creationTimeSeconds);
    calendar[dateKey] = (calendar[dateKey] || 0) + 1;

    if (!cid || !idx) continue;
    const cfId = `cf-${cid}${idx}`;

    if (sub.verdict === 'OK') {
      const iso = new Date(sub.creationTimeSeconds * 1000).toISOString();
      if (!allSolvedMap.has(cfId)) {
        allSolvedMap.set(cfId, {
          rating: prob.rating || null,
          tags: prob.tags || [],
          solvedAt: iso,
        });
        const r = prob.rating;
        if (!r) ratingBuckets.unrated += 1;
        else if (r < 1000) ratingBuckets['<1000'] += 1;
        else if (r < 1200) ratingBuckets['1000-1199'] += 1;
        else if (r < 1400) ratingBuckets['1200-1399'] += 1;
        else if (r < 1600) ratingBuckets['1400-1599'] += 1;
        else ratingBuckets['1600+'] += 1;

        for (const t of prob.tags || []) {
          tagCounts[t] = (tagCounts[t] || 0) + 1;
        }
      }
      if (curriculumCfIds.has(cfId) && !curriculumSolved[cfId]) {
        curriculumSolved[cfId] = iso;
      }
    } else if (curriculumCfIds.has(cfId)) {
      curriculumAttempted.add(cfId);
    }
  }

  for (const id of Object.keys(curriculumSolved)) {
    curriculumAttempted.delete(id);
  }

  const topTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  const ratingHistory = (ratingResp.result || []).slice(-60).map((r) => ({
    contestId: r.contestId,
    contestName: r.contestName,
    rank: r.rank,
    oldRating: r.oldRating,
    newRating: r.newRating,
    date: epochSecToDateISO(r.ratingUpdateTimeSeconds),
  }));

  const recentSubmissions = submissions.slice(0, 12).map((s) => ({
    id: s.id,
    problemId: s.problem?.contestId ? `cf-${s.problem.contestId}${s.problem.index}` : null,
    title: s.problem?.name || 'Unknown',
    rating: s.problem?.rating || null,
    verdict: s.verdict || 'TESTING',
    language: s.programmingLanguage,
    date: epochSecToDateISO(s.creationTimeSeconds),
    url: s.problem?.contestId
      ? `https://codeforces.com/problemset/problem/${s.problem.contestId}/${s.problem.index}`
      : null,
  }));

  const streaks = computeStreaks(calendar);

  return {
    snapshot: {
      syncedAt: new Date().toISOString(),
      handle: u.handle,
      rating: u.rating ?? null,
      maxRating: u.maxRating ?? null,
      rank: u.rank || 'unrated',
      maxRank: u.maxRank || 'unrated',
      avatar: u.titlePhoto || u.avatar || null,
      totalSubmissions: submissions.length,
      totalSolved: allSolvedMap.size,
      ratingBuckets,
      topTags,
      ratingHistory,
      calendar,
      streaks,
      recentSubmissions,
      contestsAttended: (ratingResp.result || []).length,
      curriculumMatchedSolved: Object.keys(curriculumSolved).length,
    },
    curriculumSolved,
    curriculumAttempted: Array.from(curriculumAttempted),
  };
}

export async function syncLeetCode(rawUsername, curriculumLcSlugs) {
  const username = rawUsername.trim();
  if (!username) throw new Error('LeetCode username is empty');

  const query = `
    query userSyncProfile($username: String!) {
      matchedUser(username: $username) {
        username
        profile {
          ranking
          realName
          userAvatar
          reputation
        }
        submitStats: submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
            submissions
          }
        }
        userCalendar {
          streak
          totalActiveDays
          submissionCalendar
        }
        tagProblemCounts {
          fundamental { tagName problemsSolved }
          intermediate { tagName problemsSolved }
          advanced { tagName problemsSolved }
        }
      }
      userContestRanking(username: $username) {
        attendedContestsCount
        rating
        globalRanking
        topPercentage
      }
      recentAcSubmissionList(username: $username, limit: 20) {
        id
        title
        titleSlug
        timestamp
      }
    }
  `;

  const resp = await fetchJson('https://leetcode.com/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      Referer: 'https://leetcode.com',
    },
    body: JSON.stringify({ query, variables: { username } }),
  });

  if (resp.errors?.length && !resp.data?.matchedUser) {
    throw new Error(resp.errors[0].message || `LeetCode user "${username}" not found`);
  }

  const mu = resp.data?.matchedUser;
  if (!mu) {
    throw new Error(`LeetCode user "${username}" not found`);
  }

  const acStats = {};
  for (const item of mu.submitStats?.acSubmissionNum || []) {
    acStats[item.difficulty] = { count: item.count, submissions: item.submissions };
  }

  const calendar = {};
  if (mu.userCalendar?.submissionCalendar) {
    try {
      const rawCal = JSON.parse(mu.userCalendar.submissionCalendar);
      for (const [ts, count] of Object.entries(rawCal)) {
        const key = epochSecToDateISO(Number(ts));
        calendar[key] = (calendar[key] || 0) + Number(count);
      }
    } catch {
      // ignore malformed calendar JSON
    }
  }

  const tagMap = new Map();
  for (const group of ['fundamental', 'intermediate', 'advanced']) {
    for (const t of mu.tagProblemCounts?.[group] || []) {
      tagMap.set(t.tagName, (tagMap.get(t.tagName) || 0) + t.problemsSolved);
    }
  }
  const topTags = Array.from(tagMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  const recentAc = resp.data?.recentAcSubmissionList || [];
  const curriculumSolved = {};
  for (const sub of recentAc) {
    const id = `lc-${sub.titleSlug}`;
    if (curriculumLcSlugs.has(sub.titleSlug)) {
      curriculumSolved[id] = new Date(Number(sub.timestamp) * 1000).toISOString();
    }
  }

  const contest = resp.data?.userContestRanking;
  const streaks = computeStreaks(calendar);

  return {
    snapshot: {
      syncedAt: new Date().toISOString(),
      username: mu.username,
      realName: mu.profile?.realName || mu.username,
      avatar: mu.profile?.userAvatar || null,
      ranking: mu.profile?.ranking || null,
      reputation: mu.profile?.reputation || 0,
      solved: {
        all: acStats.All?.count || 0,
        easy: acStats.Easy?.count || 0,
        medium: acStats.Medium?.count || 0,
        hard: acStats.Hard?.count || 0,
      },
      contest: contest
        ? {
            attendedContestsCount: contest.attendedContestsCount || 0,
            rating: Math.round(contest.rating || 0),
            globalRanking: contest.globalRanking || null,
            topPercentage: contest.topPercentage ? Number(contest.topPercentage.toFixed(1)) : null,
          }
        : null,
      topTags,
      calendar,
      streaks: {
        currentStreak: mu.userCalendar?.streak || streaks.currentStreak,
        maxStreak: streaks.maxStreak,
        totalActiveDays: mu.userCalendar?.totalActiveDays || streaks.totalActiveDays,
      },
      recentAc: recentAc.map((s) => ({
        id: s.id,
        problemId: `lc-${s.titleSlug}`,
        slug: s.titleSlug,
        title: s.title,
        date: epochSecToDateISO(Number(s.timestamp)),
        url: `https://leetcode.com/problems/${s.titleSlug}/`,
      })),
      recentAcNote: 'LeetCode public API exposes the latest 20 accepted submissions. Each sync permanently saves newly matched solves, or use Bulk Import for older solves.',
    },
    curriculumSolved,
  };
}
