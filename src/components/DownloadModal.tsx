import { Download, Laptop, Smartphone, X } from 'lucide-react';

interface DownloadModalProps {
  open: boolean;
  onClose: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

const RELEASE_BASE = 'https://github.com/Ripuhan/big-o/releases/latest/download';

export function DownloadModal({ open, onClose, canInstallPwa, onInstallPwa }: DownloadModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#2d2b28] bg-[#171615] text-[#f2efe9] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2a2826]">
          <div className="flex items-center gap-2.5">
            <img src="/icon-192.png" alt="big-O" className="w-7 h-7 rounded-lg border border-white/10" />
            <div>
              <h2 className="text-sm font-semibold">Download big-O App</h2>
              <p className="text-[11px] text-[#9c968d]">Android, iOS &amp; macOS · live account sync</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download dialog"
            className="p-1.5 rounded-lg text-[#9c968d] hover:text-[#f2efe9] hover:bg-[#242220] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {/* Android */}
          <div className="rounded-xl border border-[#2d2b28] bg-[#111010] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold">Android</span>
              <span className="ml-auto font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                .APK
              </span>
            </div>
            <p className="text-[11px] text-[#9c968d] leading-relaxed">
              Download the native APK directly, or tap Install on Chrome/Brave. Allow &ldquo;Install unknown apps&rdquo; if prompted.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={`${RELEASE_BASE}/big-O-android.apk`}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-[#ff4f00] hover:bg-[#e84700] text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download .apk
              </a>
              {canInstallPwa && (
                <button
                  type="button"
                  onClick={onInstallPwa}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-[#35322e] hover:bg-[#242220] text-[#f2efe9] cursor-pointer"
                >
                  One-tap Install
                </button>
              )}
            </div>
          </div>

          {/* iOS */}
          <div className="rounded-xl border border-[#2d2b28] bg-[#111010] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-sky-400" />
              <span className="text-sm font-semibold">iPhone &amp; iPad (iOS)</span>
              <span className="ml-auto font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400">
                .mobileconfig
              </span>
            </div>
            <p className="text-[11px] text-[#9c968d] leading-relaxed">
              Apple blocks unsigned <code className="font-mono">.ipa</code> files without Xcode/App Store. Download the official iOS Web Clip profile in Safari → <strong>Settings → Profile Downloaded → Install</strong> (or use Safari <strong>Share → Add to Home Screen</strong>).
            </p>
            <a
              href="/big-O.mobileconfig"
              download="big-O.mobileconfig"
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-[#242220] hover:bg-[#2f2c29] border border-[#383531] text-[#f2efe9] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download for iOS
            </a>
          </div>

          {/* macOS */}
          <div className="rounded-xl border border-[#2d2b28] bg-[#111010] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-[#f2efe9]" />
              <span className="text-sm font-semibold">macOS (Apple Silicon)</span>
              <span className="ml-auto font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[#d8d3ca]">
                .app.zip
              </span>
            </div>
            <p className="text-[11px] text-[#9c968d] leading-relaxed">
              Native 1.6 MB <code className="font-mono">big-O.app</code> (no Chrome/Brave needed). Unzip and drag to Applications.
            </p>
            <a
              href={`${RELEASE_BASE}/big-O-macOS.zip`}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-[#242220] hover:bg-[#2f2c29] border border-[#383531] text-[#f2efe9] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download for Mac
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
