import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  PlaySquare,
  RefreshCw,
  RotateCcw,
  Sun,
  UserCheck,
} from 'lucide-react';
import { api, setStoredToken } from './api';
import type {
  AppTab,
  AuthUser,
  Curriculum,
  LectureState,
  Problem,
  ProblemStatus,
  ReviewQuality,
  SyncReport,
  UserState,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { DownloadModal } from './components/DownloadModal';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { LectureView } from './components/LectureView';
import { ProblemBank } from './components/ProblemBank';
import { RevisionQueue } from './components/RevisionQueue';
import { SyncSettings } from './components/SyncSettings';

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [curriculum, setCurriculum] = useState<Curriculum | null>(null);
  const [state, setState] = useState<UserState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedLecture, setSelectedLecture] = useState<number>(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastReport, setLastReport] = useState<SyncReport | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [deferredInstall, setDeferredInstall] = useState<any>(null);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<string | null>(null);
  const inFlightRef = useRef(0);
  const updatedAtRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstall(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleInstallPwa = async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice.catch(() => {});
    setDeferredInstall(null);
    setDownloadOpen(false);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    updatedAtRef.current = state?.updatedAt;
  }, [state?.updatedAt]);

  const loadWorkspace = async () => {
    const [curr, st] = await Promise.all([api.getCurriculum(), api.getState()]);
    setCurriculum(curr);
    setState(st);
    updatedAtRef.current = st.updatedAt;
    setSelectedLecture(st.lastSelectedLecture || 1);
    document.documentElement.classList.toggle('dark', st.theme !== 'light');
    setCloudSyncedAt(new Date().toISOString());
  };

  useEffect(() => {
    api
      .getMe()
      .then(async ({ user: me }) => {
        setUser(me);
        if (me) {
          await loadWorkspace();
        }
      })
      .catch((err) => setError(err.message || 'Failed to connect to server'))
      .finally(() => setAuthChecked(true));
  }, []);

  const handleAuthenticated = async (authedUser: AuthUser, migratedLegacy?: boolean) => {
    setError(null);
    setState(null);
    setLastReport(null);
    setActiveTab('dashboard');
    setSelectedLecture(1);
    updatedAtRef.current = undefined;
    setUser(authedUser);
    try {
      await loadWorkspace();
      if (migratedLegacy) {
        showToast('Welcome! Your existing progress has been restored to your account.');
      } else {
        showToast(`Signed in as @${authedUser.username}`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load workspace');
    }
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    setUser(null);
    setState(null);
    setCloudSyncedAt(null);
    setLastReport(null);
    setActiveTab('dashboard');
    setSelectedLecture(1);
    updatedAtRef.current = undefined;
    document.documentElement.classList.add('dark');
  };

  // Cross-device live sync: pull fresh state on focus, tab wake, and every 5s while visible
  useEffect(() => {
    if (!user) return;
    const pullState = async () => {
      if (document.hidden || inFlightRef.current > 0) return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      const isTyping = activeTag === 'TEXTAREA' || activeTag === 'INPUT';
      try {
        const fresh = await api.getState();
        setCloudSyncedAt(new Date().toISOString());
        if (inFlightRef.current > 0) return;
        if (fresh.updatedAt && fresh.updatedAt !== updatedAtRef.current) {
          updatedAtRef.current = fresh.updatedAt;
          setState((prev) => {
            if (!prev) return fresh;
            document.documentElement.classList.toggle('dark', fresh.theme !== 'light');
            return isTyping ? { ...fresh, lectures: prev.lectures } : fresh;
          });
        }
      } catch (err: any) {
        if (err?.status === 401) {
          setStoredToken(null);
          setUser(null);
          setState(null);
          setCloudSyncedAt(null);
        }
      }
    };

    const timer = window.setInterval(pullState, 5000);
    window.addEventListener('focus', pullState);
    document.addEventListener('visibilitychange', pullState);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', pullState);
      document.removeEventListener('visibilitychange', pullState);
    };
  }, [user]);

  // Keyboard shortcuts [ and ] when on LectureView (outside inputs)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (activeTab !== 'lecture' || !curriculum) return;
      if (e.key === '[' && selectedLecture > 1) {
        handleSelectLecture(selectedLecture - 1);
      } else if (e.key === ']' && selectedLecture < curriculum.lectures.length) {
        handleSelectLecture(selectedLecture + 1);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeTab, selectedLecture, curriculum]);

  const indexedProblems = useMemo(() => {
    if (!curriculum) return [];
    const seen = new Map<
      string,
      { problem: Problem; firstLecture: { order: number; shortTitle: string; moduleId: string } }
    >();
    for (const lec of curriculum.lectures) {
      for (const prob of lec.problems) {
        if (!seen.has(prob.id)) {
          seen.set(prob.id, {
            problem: prob,
            firstLecture: { order: lec.order, shortTitle: lec.shortTitle, moduleId: lec.moduleId },
          });
        }
      }
    }
    return Array.from(seen.values());
  }, [curriculum]);

  const uniqueProblems = useMemo(() => indexedProblems.map((x) => x.problem), [indexedProblems]);

  const dueCount = useMemo(() => {
    if (!state) return 0;
    const todayISO = new Date().toISOString().slice(0, 10);
    return uniqueProblems.filter((p) => {
      const ps = state.problems[p.id];
      if (!ps) return false;
      if (ps.status === 'revise') return true;
      return ps.status === 'solved' && ps.revision?.dueAt && ps.revision.dueAt <= todayISO;
    }).length;
  }, [state, uniqueProblems]);

  const trackMutation = async <T,>(fn: () => Promise<T>): Promise<T> => {
    inFlightRef.current += 1;
    try {
      return await fn();
    } finally {
      inFlightRef.current = Math.max(0, inFlightRef.current - 1);
    }
  };

  const handleSelectLecture = async (order: number) => {
    setSelectedLecture(order);
    setActiveTab('lecture');
    setState((prev) => (prev ? { ...prev, lastSelectedLecture: order } : prev));
    trackMutation(() => api.updateSettings({ lastSelectedLecture: order }))
      .then((res) => {
        updatedAtRef.current = res.updatedAt;
      })
      .catch(() => {});
  };

  const handleToggleTheme = async () => {
    if (!state) return;
    const next = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    setState({ ...state, theme: next });
    const res = await trackMutation(() => api.updateSettings({ theme: next }));
    updatedAtRef.current = res.updatedAt;
  };

  const handleUpdateLecture = async (order: number, patch: Partial<LectureState>) => {
    const res = await trackMutation(() => api.updateLecture(order, patch));
    setState((prev) =>
      prev
        ? {
            ...prev,
            lectures: { ...prev.lectures, [String(order)]: res.lecture },
            activity: res.activity,
          }
        : prev,
    );
    if (typeof patch.watched === 'boolean') {
      showToast(patch.watched ? `Lecture ${order} marked watched` : `Lecture ${order} unmarked`);
    }
  };

  const handleProblemStatus = async (id: string, status: ProblemStatus) => {
    const res = await trackMutation(() => api.updateProblem(id, { status, source: 'manual' }));
    setState((prev) =>
      prev
        ? {
            ...prev,
            problems: { ...prev.problems, [id]: res.problem },
            activity: res.activity,
          }
        : prev,
    );
  };

  const handleProblemBookmark = async (id: string, bookmarked: boolean) => {
    const res = await trackMutation(() => api.updateProblem(id, { bookmarked }));
    setState((prev) =>
      prev ? { ...prev, problems: { ...prev.problems, [id]: res.problem } } : prev,
    );
  };

  const handleProblemNote = async (id: string, note: string) => {
    const res = await trackMutation(() => api.updateProblem(id, { note }));
    setState((prev) =>
      prev ? { ...prev, problems: { ...prev.problems, [id]: res.problem } } : prev,
    );
    showToast('Problem note saved');
  };

  const handleProblemReview = async (id: string, quality: ReviewQuality) => {
    const res = await trackMutation(() => api.reviewProblem(id, quality));
    setState((prev) =>
      prev
        ? {
            ...prev,
            problems: { ...prev.problems, [id]: res.problem },
            activity: res.activity,
          }
        : prev,
    );
    showToast(`Scheduled next review for ${res.problem.revision.dueAt}`);
  };

  const handleSync = async (handles?: { leetcode: string; codeforces: string }) => {
    if (!state) return;
    const lc = handles ? handles.leetcode : state.handles.leetcode;
    const cf = handles ? handles.codeforces : state.handles.codeforces;
    if (!lc && !cf) {
      setActiveTab('sync');
      showToast('Add your LeetCode or Codeforces username first');
      return;
    }
    setSyncing(true);
    try {
      const res = await api.syncProfiles({ leetcode: lc, codeforces: cf });
      setState(res.state);
      setLastReport(res.report);
      const newly = res.report.newlySolved.length;
      showToast(
        newly > 0 ? `Synced! Auto-marked ${newly} new solved problem(s)` : 'Profiles synced — up to date!',
      );
    } catch (err: any) {
      showToast(err.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleBulkImportLC = async (text: string) => {
    const res = await api.importLeetCode(text);
    setState(res.state);
    showToast(`Imported ${res.matchedCount} LeetCode solve(s)`);
    return res.matchedCount;
  };

  const handleUpdateDailyGoal = async (goal: number) => {
    const res = await api.updateSettings({ dailyGoal: goal });
    setState(res);
    showToast(`Daily goal updated to ${goal}`);
  };

  const handleImportBackup = async (data: UserState) => {
    const res = await api.importBackup(data);
    setState(res);
    document.documentElement.classList.toggle('dark', res.theme !== 'light');
    showToast('Backup restored');
  };

  if (!authChecked) {
    return (
      <div className="h-full flex items-center justify-center bg-[#111010]">
        <div className="text-xs font-mono text-[#9c968d] animate-pulse">Loading big-O…</div>
      </div>
    );
  }

  if (!user && !error) {
    return (
      <>
        <AuthScreen
          onAuthenticated={handleAuthenticated}
          onOpenDownloads={() => setDownloadOpen(true)}
        />
        <DownloadModal
          open={downloadOpen}
          onClose={() => setDownloadOpen(false)}
          canInstallPwa={Boolean(deferredInstall)}
          onInstallPwa={handleInstallPwa}
        />
      </>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="surface-card rounded-xl p-6 max-w-md space-y-2 text-center">
          <h1 className="text-base font-semibold text-rose-400">Could not load big-O API</h1>
          <p className="text-xs text-[var(--text-muted)]">{error}</p>
          <p className="text-[11px] font-mono text-[var(--text-faint)]">
            Run <code className="px-1.5 py-0.5 rounded bg-[var(--surface-elevated)]">npm run dev</code> in /Users/ripuhan/Desktop/DSA
          </p>
        </div>
      </div>
    );
  }

  if (!curriculum || !state) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-xs font-mono text-[var(--text-muted)] animate-pulse">
          Loading 144 lectures &amp; 500 curated problems...
        </div>
      </div>
    );
  }

  const currentLecture =
    curriculum.lectures.find((l) => l.order === selectedLecture) || curriculum.lectures[0];
  const currentModule =
    curriculum.modules.find((m) => m.id === currentLecture.moduleId) || curriculum.modules[0];

  const navItems: { id: AppTab; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'lecture', label: 'Lecture', icon: PlaySquare },
    { id: 'problems', label: 'Problems', icon: ListChecks },
    { id: 'revision', label: 'Revision', icon: RotateCcw, badge: dueCount || undefined },
    { id: 'sync', label: 'Sync', icon: UserCheck },
  ];

  return (
    <div key={user?.id} className="h-full flex overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <Sidebar
        curriculum={curriculum}
        state={state}
        selectedLecture={selectedLecture}
        activeTab={activeTab}
        onSelectLecture={handleSelectLecture}
        openMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 shrink-0 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-[var(--surface-elevated)] text-[var(--text-muted)]"
              aria-label="Open curriculum sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>

            <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 sm:px-3 py-1.5 rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-[var(--rev-soft)] text-[var(--rev)]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {cloudSyncedAt && (
              <span
                className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono text-[var(--text-faint)] px-2 py-1 rounded-md border border-[var(--border)]"
                title="Auto-syncing live across devices every 5s"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            )}
            <button
              onClick={() => handleSync()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 sm:px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
              title="Sync LeetCode & Codeforces profiles"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-[var(--accent)]' : ''}`} />
              <span className="hidden md:inline">{syncing ? 'Syncing' : 'Sync'}</span>
            </button>

            <button
              onClick={() => setDownloadOpen(true)}
              className="p-2 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              title="Download big-O for Android, iOS & Mac"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleToggleTheme}
              className="p-2 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] cursor-pointer"
              title={`Switch to ${state.theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {state.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              title={`Signed in as @${user?.username} — Sign out`}
            >
              <span className="hidden lg:inline font-mono text-[11px] max-w-[90px] truncate">
                @{user?.username}
              </span>
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Scrollable Main Area */}
        <main className="flex-1 overflow-y-auto">
          {activeTab === 'dashboard' && (
            <Dashboard
              curriculum={curriculum}
              state={state}
              uniqueProblems={uniqueProblems}
              syncing={syncing}
              onSyncNow={() => handleSync()}
              onSelectLecture={handleSelectLecture}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'lecture' && (
            <LectureView
              lecture={currentLecture}
              moduleInfo={currentModule}
              totalLectures={curriculum.lectures.length}
              lectureState={state.lectures[String(currentLecture.order)]}
              problemStates={state.problems}
              onSelectLecture={handleSelectLecture}
              onUpdateLecture={handleUpdateLecture}
              onProblemStatus={handleProblemStatus}
              onProblemBookmark={handleProblemBookmark}
              onProblemNote={handleProblemNote}
              onProblemReview={handleProblemReview}
            />
          )}

          {activeTab === 'problems' && (
            <ProblemBank
              curriculum={curriculum}
              indexedProblems={indexedProblems}
              problemStates={state.problems}
              onStatusChange={handleProblemStatus}
              onBookmarkToggle={handleProblemBookmark}
              onNoteSave={handleProblemNote}
              onReview={handleProblemReview}
              onJumpToLecture={handleSelectLecture}
            />
          )}

          {activeTab === 'revision' && (
            <RevisionQueue
              indexedProblems={indexedProblems}
              problemStates={state.problems}
              onStatusChange={handleProblemStatus}
              onBookmarkToggle={handleProblemBookmark}
              onNoteSave={handleProblemNote}
              onReview={handleProblemReview}
              onJumpToLecture={handleSelectLecture}
            />
          )}

          {activeTab === 'sync' && (
            <SyncSettings
              username={user?.username || 'user'}
              state={state}
              syncing={syncing}
              lastReport={lastReport}
              onSaveAndSync={handleSync}
              onBulkImportLC={handleBulkImportLC}
              onUpdateDailyGoal={handleUpdateDailyGoal}
              onImportBackup={handleImportBackup}
            />
          )}
        </main>
      </div>

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border)] shadow-lg text-xs font-medium text-[var(--text)]">
          {toast}
        </div>
      )}

      <DownloadModal
        open={downloadOpen}
        onClose={() => setDownloadOpen(false)}
        canInstallPwa={Boolean(deferredInstall)}
        onInstallPwa={handleInstallPwa}
      />
    </div>
  );
}
