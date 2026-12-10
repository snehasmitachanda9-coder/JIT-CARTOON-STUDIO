import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { ExportProgress } from '../types/studio2d';

interface ExportModalProps {
  exportState: ExportProgress;
  onCancel: () => void;
  onClose: () => void;
}

function formatBytes(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportModal({ exportState, onCancel, onClose }: ExportModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasStartedPreview, setHasStartedPreview] = useState(false);

  if (
    !exportState.active &&
    !exportState.downloadUrl &&
    !exportState.errorMessage
  ) {
    return null;
  }

  const pct = Math.max(0, Math.min(100, Math.round(exportState.progress * 100)));
  const sizeLabel = formatBytes(exportState.fileSizeBytes);
  const hasFrameCounter =
    typeof exportState.frameCurrent === 'number' &&
    typeof exportState.frameTotal === 'number' &&
    exportState.frameTotal > 0;

  const handlePreviewMp4 = () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      v.currentTime = 0;
      const playPromise = v.play();
      setHasStartedPreview(true);
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // User can also press native play button
        });
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-[#131824] border border-white/12 shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                exportState.errorMessage
                  ? 'bg-rose-500/15 border-rose-500/35'
                  : exportState.active
                    ? 'bg-amber-500/15 border-amber-500/30'
                    : 'bg-emerald-500/15 border-emerald-500/35'
              }`}
            >
              {exportState.errorMessage ? (
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              ) : exportState.active ? (
                <Film className="w-4 h-4 text-amber-400 animate-pulse" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-100 truncate">
                {exportState.errorMessage
                  ? 'MP4 Export Issue'
                  : exportState.active
                    ? `Encoding MP4... (${pct}%)`
                    : 'Standard MP4 Video Ready'}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {exportState.errorMessage || exportState.statusText}
              </p>
            </div>
          </div>

          {!exportState.active && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-slate-200 cursor-pointer shrink-0"
              aria-label="Close export modal"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {exportState.active ? (
          <div className="space-y-3">
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-[width] duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-300 font-medium truncate">
                {hasFrameCounter
                  ? `Frame ${exportState.frameCurrent} / ${exportState.frameTotal}`
                  : exportState.statusText}
              </span>
              <span className="font-mono-tabular text-amber-400 font-semibold shrink-0">
                {pct}%
              </span>
            </div>
            {exportState.formatLabel && (
              <div className="flex items-center justify-between text-[11px] text-slate-400 bg-white/4 border border-white/8 rounded-lg px-2.5 py-1.5">
                <span>Format: {exportState.formatLabel}</span>
                <span className="text-emerald-300 font-medium">.MP4 Faststart</span>
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onCancel}
                className="px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-200 cursor-pointer"
              >
                Cancel Export
              </button>
            </div>
          </div>
        ) : exportState.errorMessage ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-200 leading-relaxed">
              {exportState.errorMessage}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          exportState.downloadUrl && (
            <div className="space-y-3">
              <video
                ref={videoRef}
                src={exportState.downloadUrl}
                controls
                playsInline
                preload="auto"
                className="w-full max-h-60 rounded-xl bg-black border border-white/10"
              />

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 bg-white/4 border border-white/8 rounded-lg px-2.5 py-1.5">
                <span className="truncate font-medium">{exportState.fileName}</span>
                <span className="text-emerald-300 font-semibold shrink-0">
                  {[exportState.formatLabel || 'H.264 + AAC', sizeLabel]
                    .filter(Boolean)
                    .join(' • ')}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handlePreviewMp4}
                  className="px-3 py-2 rounded-lg bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/35 text-xs font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {hasStartedPreview ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>
                    {hasStartedPreview
                      ? 'Replay MP4'
                      : 'Preview Exported MP4'}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Done
                  </button>
                  <a
                    href={exportState.downloadUrl}
                    download={exportState.fileName}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save MP4 to Device</span>
                  </a>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
