# big-O

**Live App:** [https://big-o-dsa.vercel.app](https://big-o-dsa.vercel.app)

A focused full-stack DSA study platform for Apna College's **Complete C++ DSA** playlist (144 ordered lectures), paired with **539 verified LeetCode & Codeforces problems** (350 LC + 189 CF), official YouTube chapters, SM-2 spaced repetition, live profile syncing, and a native macOS app.

## Features

- **144 Ordered Lectures (17 Modules)** — Exact Apna College C++ DSA sequence with **416 official YouTube chapters** across the 49 lectures that publish them, plus personal timestamp bookmarks and autosaved notes.
- **539 Syllabus-Strict Problems** — Verified LeetCode (free only) and Codeforces problems mapped to match each lecture without premature topics.
- **Live LeetCode & Codeforces Sync** — Tracks Codeforces full submission history, rating graph, rating buckets, and matches solved/attempted problems; tracks LeetCode solved counts, contest rating, streak, topics, and latest accepted submissions (plus Bulk Import for older solves).
- **SM-2 Revision Queue & Streak Heatmap** — Auto-schedules solved problems for spaced repetition (`Again` / `Hard` / `Good` / `Easy`) alongside a 26-week unified heatmap.
- **Cross-Device Sync** — Runs against **private Vercel Blob** (or optional Postgres via `DATABASE_URL`) in production with live polling and `no-store` caching, and falls back to `server/data/user-state.json` locally.
- **Native macOS App (`big-O.app`)** — Lightweight `arm64` Swift + `WKWebView` wrapper in `macos/BigOApp.swift` with native fullscreen, menu bar, and external link handling.

## Local Development

```bash
npm install
npm run dev      # API (:3001) + Vite (:5173)
```

Production local mode:

```bash
npm run build
npm start        # http://localhost:3001
```

## Build the Native macOS App

```bash
swiftc -O -framework Cocoa -framework WebKit macos/BigOApp.swift -o big-O.app/Contents/MacOS/big-O
codesign --force --deep -s - big-O.app
```

## Deploy to Vercel

1. Connect a **private Vercel Blob** store (`BLOB_READ_WRITE_TOKEN`) or Postgres database (`DATABASE_URL`).
2. Deploy with `vercel --prod`.
3. Optionally point `big-O.app` to your deployed URL via **big-O → Set Server URL…** (`Cmd+,`).
