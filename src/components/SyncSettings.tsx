import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { SyncReport, UserState } from '../types';
import { cfRankColor, RatingChart } from './RatingChart';
import { Heatmap } from './Heatmap';

interface SyncSettingsProps {
  username: string;
  state: UserState;
  syncing: boolean;
  lastReport: SyncReport | null;
  onSaveAndSync: (handles: { leetcode: string; codeforces: string }) => Promise<void>;
  onBulkImportLC: (text: string) => Promise<number>;
  onUpdateDailyGoal: (goal: number) => Promise<void>;
  onImportBackup: (data: UserState) => Promise<void>;
}

export function SyncSettings({
  username,
  state,
  syncing,
  lastReport,
  onSaveAndSync,
  onBulkImportLC,
  onUpdateDailyGoal,
  onImportBackup,
}: SyncSettingsProps) {
  const [lcHandle, setLcHandle] = useState(state.handles.leetcode);
  const [cfHandle, setCfHandle] = useState(state.handles.codeforces);
  const [bulkText, setBulkText] = useState('');
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [dailyGoal, setDailyGoal] = useState(state.dailyGoal);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  useEffect(() => {
    setLcHandle(state.handles.leetcode);
    setCfHandle(state.handles.codeforces);
  }, [state.handles.leetcode, state.handles.codeforces]);

  useEffect(() => {
    setDailyGoal(state.dailyGoal);
  }, [state.dailyGoal]);

  const lcSnap = state.sync.leetcode;
  const cfSnap = state.sync.codeforces;

  const handleBulk = async () => {
    if (!bulkText.trim()) return;
    const count = await onBulkImportLC(bulkText);
    setBulkMsg(`Matched and marked ${count} LeetCode curriculum problems as solved.`);
    setBulkText('');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      await onImportBackup(parsed);
      setBackupMsg('Backup restored successfully.');
    } catch {
      setBackupMsg('Failed to read backup JSON file.');
    }
    e.target.value = '';
  };

  return (
    <div className="max-w-5xl mx-auto p-5 sm:p-7 space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">LeetCode & Codeforces Sync</h1>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Link your own LeetCode &amp; Codeforces handles for <strong>@{username}</strong> — completely separate from every other account.
        </p>
      </div>

      {/* Handle Linking Card */}
      <div className="surface-card rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text)] flex items-center gap-2">
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--lc-soft)] text-[var(--lc)] font-semibold">
                LC
              </span>
              LeetCode Username
            </label>
            <input
              value={lcHandle}
              onChange={(e) => setLcHandle(e.target.value)}
              placeholder="e.g. tourist or your_username"
              className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--surface-elevated)] border border-[var(--border)] focus:outline-none focus:border-[var(--lc)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text)] flex items-center gap-2">
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--cf-soft)] text-[var(--cf)] font-semibold">
                CF
              </span>
              Codeforces Handle
            </label>
            <input
              value={cfHandle}
              onChange={(e) => setCfHandle(e.target.value)}
              placeholder="e.g. your_cf_handle"
              className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--surface-elevated)] border border-[var(--border)] focus:outline-none focus:border-[var(--cf)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            disabled={syncing || (!lcHandle.trim() && !cfHandle.trim())}
            onClick={() => onSaveAndSync({ leetcode: lcHandle.trim(), codeforces: cfHandle.trim() })}
            className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing Profiles...' : 'Save & Sync Both'}
          </button>

          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>Daily goal:</span>
            <input
              type="number"
              min={1}
              max={50}
              value={dailyGoal}
              onChange={(e) => setDailyGoal(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
              onBlur={() => onUpdateDailyGoal(dailyGoal)}
              className="w-16 text-center font-mono px-2 py-1 rounded-md bg-[var(--surface-elevated)] border border-[var(--border)]"
            />
            <span>actions/day</span>
          </div>
        </div>

        {lastReport && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--border)] text-xs">
            {lastReport.codeforces && (
              <div className="flex items-center gap-2">
                {lastReport.codeforces.ok ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>
                      Codeforces synced: <strong>{lastReport.codeforces.matchedSolved}</strong> course problems matched (
                      {lastReport.codeforces.totalSolved} total solved).
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="text-rose-400">Codeforces: {lastReport.codeforces.error}</span>
                  </>
                )}
              </div>
            )}
            {lastReport.leetcode && (
              <div className="flex items-center gap-2">
                {lastReport.leetcode.ok ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>
                      LeetCode synced: <strong>{lastReport.leetcode.totalSolved}</strong> total solved ·{' '}
                      {lastReport.leetcode.recentMatched} matched from latest 20 ACs (
                      {lastReport.leetcode.totalCurriculumSolved} total saved in course sheet).
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="text-rose-400">LeetCode: {lastReport.leetcode.error}</span>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Codeforces Deep Analytics */}
      {cfSnap && (
        <div className="surface-card rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <span style={{ color: cfRankColor(cfSnap.rank) }}>{cfSnap.handle}</span>
                <span className="text-xs font-normal capitalize text-[var(--text-muted)]">
                  ({cfSnap.rank} · max {cfSnap.maxRank})
                </span>
              </h2>
              <p className="text-[11px] text-[var(--text-faint)] font-mono">
                {cfSnap.totalSolved} solved · {cfSnap.totalSubmissions} submissions · {cfSnap.contestsAttended} contests
              </p>
            </div>
            <a
              href={`https://codeforces.com/profile/${cfSnap.handle}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[var(--cf)] hover:underline inline-flex items-center gap-1"
            >
              View Profile <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <RatingChart history={cfSnap.ratingHistory} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)]">Solved by Rating</h3>
              <div className="space-y-1.5">
                {['<1000', '1000-1199', '1200-1399', '1400-1599', '1600+'].map((bucket) => {
                  const val = cfSnap.ratingBuckets[bucket] || 0;
                  const maxVal = Math.max(1, ...Object.values(cfSnap.ratingBuckets));
                  return (
                    <div key={bucket} className="flex items-center gap-2 text-xs tabular-nums">
                      <span className="font-mono text-[11px] w-20 text-[var(--text-muted)]">{bucket}</span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--cf)] rounded-full"
                          style={{ width: `${Math.round((val / maxVal) * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] w-9 text-right">{val}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)]">Recent Submissions</h3>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {cfSnap.recentSubmissions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded bg-[var(--surface-elevated)]/70"
                  >
                    <a
                      href={s.url || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate hover:underline font-medium"
                    >
                      {s.title}
                    </a>
                    <span
                      className={`font-mono shrink-0 text-[10px] ${
                        s.verdict === 'OK' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {s.verdict === 'OK' ? 'AC' : s.verdict.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <Heatmap counts={cfSnap.calendar} weeks={26} title="Codeforces Submission Calendar" />
        </div>
      )}

      {/* LeetCode Deep Analytics */}
      {lcSnap && (
        <div className="surface-card rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <span className="text-[var(--lc)]">@{lcSnap.username}</span>
                {lcSnap.contest && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[var(--lc-soft)] text-[var(--lc)]">
                    Contest {lcSnap.contest.rating} (Top {lcSnap.contest.topPercentage}%)
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-[var(--text-faint)] font-mono">
                {lcSnap.solved.all} solved (E:{lcSnap.solved.easy} · M:{lcSnap.solved.medium} · H:{lcSnap.solved.hard}) · Rank #
                {lcSnap.ranking?.toLocaleString() ?? '—'}
              </p>
            </div>
            <a
              href={`https://leetcode.com/u/${lcSnap.username}/`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[var(--lc)] hover:underline inline-flex items-center gap-1"
            >
              View Profile <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)]">Top LeetCode Topics</h3>
              <div className="flex flex-wrap gap-1.5">
                {lcSnap.topTags.map((t) => (
                  <span
                    key={t.name}
                    className="text-[11px] px-2 py-1 rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] tabular-nums"
                  >
                    {t.name} <strong className="font-mono text-[var(--lc)]">{t.count}</strong>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)]">Recent Accepted (Latest 20)</h3>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {lcSnap.recentAc.length === 0 ? (
                  <p className="text-xs text-[var(--text-faint)]">No recent public AC submissions returned.</p>
                ) : (
                  lcSnap.recentAc.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded bg-[var(--surface-elevated)]/70"
                    >
                      <a href={s.url} target="_blank" rel="noreferrer" className="truncate hover:underline font-medium">
                        {s.title}
                      </a>
                      <span className="font-mono text-[10px] text-[var(--text-faint)] shrink-0">{s.date}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[var(--text-muted)] bg-[var(--surface-elevated)]/60 border border-[var(--border)] rounded-lg px-3 py-2">
            {lcSnap.recentAcNote}
          </p>

          <Heatmap counts={lcSnap.calendar} weeks={26} title="LeetCode Submission Calendar" />
        </div>
      )}

      {/* Bulk Import Older LeetCode Solves */}
      <div className="surface-card rounded-xl p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Bulk Import Older LeetCode Solves</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Paste problem numbers (e.g. <code className="font-mono">1, 53, 121, 238</code>), slugs (
            <code className="font-mono">two-sum, 3sum</code>), or LeetCode URLs separated by spaces, commas, or newlines.
          </p>
        </div>
        <textarea
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          rows={3}
          placeholder="1, 53, 121, maximum-subarray, https://leetcode.com/problems/container-with-most-water/"
          className="w-full p-3 text-xs font-mono rounded-lg bg-[var(--surface-elevated)] border border-[var(--border)] focus:outline-none focus:border-[var(--accent)]"
        />
        <div className="flex items-center gap-3">
          <button
            onClick={handleBulk}
            className="text-xs font-medium px-3.5 py-2 rounded-lg bg-[var(--lc)] text-white hover:opacity-90 cursor-pointer"
          >
            Mark Matching Problems Solved
          </button>
          {bulkMsg && <span className="text-xs text-[var(--accent)]">{bulkMsg}</span>}
        </div>
      </div>

      {/* Backup Export / Import */}
      <div className="surface-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Local Data Backup</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Every account stores its own progress separately in private cloud storage. Export a JSON backup anytime.
          </p>
          {backupMsg && <p className="text-xs text-[var(--accent)] mt-1">{backupMsg}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              api
                .exportBackup(`big-o-${username}-backup.json`)
                .then(() => setBackupMsg('Backup downloaded.'))
                .catch(() => setBackupMsg('Export failed.'))
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Restore JSON
            <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
}
