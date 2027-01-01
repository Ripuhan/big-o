export type Platform = 'leetcode' | 'codeforces';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type ProblemStatus = 'todo' | 'attempted' | 'solved' | 'revise';
export type ReviewQuality = 'again' | 'hard' | 'good' | 'easy';
export type AppTab = 'dashboard' | 'lecture' | 'problems' | 'revision' | 'sync';

export interface Problem {
  id: string;
  platform: Platform;
  externalId: string;
  slug?: string;
  contestId?: number;
  index?: string;
  title: string;
  difficulty: Difficulty;
  rating: number | null;
  url: string;
  tags: string[];
  role: 'lecture' | 'practice';
  note: string;
}

export interface VideoChapter {
  seconds: number;
  label: string;
}

export interface Lecture {
  order: number;
  videoId: string;
  title: string;
  shortTitle: string;
  duration: string;
  durationSeconds: number;
  moduleId: string;
  isMeta: boolean;
  metaType: 'setup' | 'update' | null;
  summary: string;
  chapters?: VideoChapter[];
  problems: Problem[];
}

export interface ModuleInfo {
  id: string;
  title: string;
  description: string;
  range: [number, number];
}

export interface PlaylistMeta {
  id: string;
  title: string;
  channel: string;
  instructor: string;
  totalVideos: number;
  lastUpdated: string;
  url: string;
}

export interface Curriculum {
  playlist: PlaylistMeta;
  modules: ModuleInfo[];
  lectures: Lecture[];
}

export interface LectureTimestamp {
  id: string;
  label: string;
  seconds: number;
}

export interface LectureState {
  watched: boolean;
  watchedAt: string | null;
  bookmarked: boolean;
  notes: string;
  timestamps: LectureTimestamp[];
}

export interface RevisionState {
  reps: number;
  interval: number;
  ease: number;
  dueAt: string | null;
  lastReviewedAt: string | null;
}

export interface ProblemState {
  status: ProblemStatus;
  source: 'manual' | 'leetcode' | 'codeforces';
  bookmarked: boolean;
  solvedAt: string | null;
  lastAttemptedAt: string | null;
  note: string;
  revision: RevisionState;
}

export interface ActivityDay {
  lectures: number;
  problems: number;
  reviews: number;
}

export interface CodeforcesRatingPoint {
  contestId: number;
  contestName: string;
  rank: number;
  oldRating: number;
  newRating: number;
  date: string;
}

export interface CodeforcesSnapshot {
  syncedAt: string;
  handle: string;
  rating: number | null;
  maxRating: number | null;
  rank: string;
  maxRank: string;
  avatar: string | null;
  totalSubmissions: number;
  totalSolved: number;
  ratingBuckets: Record<string, number>;
  topTags: { name: string; count: number }[];
  ratingHistory: CodeforcesRatingPoint[];
  calendar: Record<string, number>;
  streaks: { currentStreak: number; maxStreak: number; totalActiveDays: number };
  recentSubmissions: {
    id: number;
    problemId: string | null;
    title: string;
    rating: number | null;
    verdict: string;
    language: string;
    date: string;
    url: string | null;
  }[];
  contestsAttended: number;
  curriculumMatchedSolved: number;
}

export interface LeetCodeSnapshot {
  syncedAt: string;
  username: string;
  realName: string;
  avatar: string | null;
  ranking: number | null;
  reputation: number;
  solved: { all: number; easy: number; medium: number; hard: number };
  contest: {
    attendedContestsCount: number;
    rating: number;
    globalRanking: number | null;
    topPercentage: number | null;
  } | null;
  topTags: { name: string; count: number }[];
  calendar: Record<string, number>;
  streaks: { currentStreak: number; maxStreak: number; totalActiveDays: number };
  recentAc: {
    id: string;
    problemId: string;
    slug: string;
    title: string;
    date: string;
    url: string;
  }[];
  curriculumMatchedSolved?: number;
  recentMatchedThisSync?: number;
  recentAcNote: string;
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
}

export interface UserState {
  version: number;
  updatedAt?: string;
  handles: { leetcode: string; codeforces: string };
  theme: 'dark' | 'light';
  dailyGoal: number;
  lastSelectedLecture: number;
  lectures: Record<string, LectureState>;
  problems: Record<string, ProblemState>;
  activity: Record<string, ActivityDay>;
  sync: {
    leetcode: LeetCodeSnapshot | null;
    codeforces: CodeforcesSnapshot | null;
  };
}

export interface SyncReport {
  leetcode: {
    ok: boolean;
    recentMatched?: number;
    totalCurriculumSolved?: number;
    totalSolved?: number;
    error?: string;
  } | null;
  codeforces: {
    ok: boolean;
    matchedSolved?: number;
    totalSolved?: number;
    error?: string;
  } | null;
  newlySolved: string[];
}
