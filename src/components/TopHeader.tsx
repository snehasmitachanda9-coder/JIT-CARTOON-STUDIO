import React, { useState } from 'react';
import {
  ArrowUpFromLine,
  ChevronLeft,
  Cloud,
  CloudOff,
  HelpCircle,
  Loader2,
  Monitor,
  Save,
  Smartphone,
  Sparkles,
  Square as SquareIcon,
  X,
} from 'lucide-react';
import { AspectRatioMode } from '../types/studio2d';

interface TopHeaderProps {
  projectName: string;
  aspectRatio: AspectRatioMode;
  hasCreatedProject: boolean;
  isExporting: boolean;
  isAiDirectorOpen?: boolean;
  cloudUserEmail?: string | null;
  cloudUserName?: string | null;
  isCloudSyncing?: boolean;
  onSignInCloud?: () => void;
  onSignOutCloud?: () => void;
  onOpenAiDirector: () => void;
  onChangeAspectRatio: (ratio: AspectRatioMode) => void;
  onNewProject: () => void;
  onSaveProject: () => void;
  onExportVideo: () => void;
}

export function TopHeader({
  projectName,
  aspectRatio,
  hasCreatedProject,
  isExporting,
  isAiDirectorOpen,
  cloudUserEmail,
  cloudUserName,
  isCloudSyncing,
  onSignInCloud,
  onSignOutCloud,
  onOpenAiDirector,
  onChangeAspectRatio,
  onNewProject,
  onSaveProject,
  onExportVideo,
}: TopHeaderProps) {
  const [showHelp, setShowHelp] = useState(false);

  const cycleAspectRatio = () => {
    const next: AspectRatioMode =
      aspectRatio === '16:9' ? '9:16' : aspectRatio === '9:16' ? '1:1' : '16:9';
    onChangeAspectRatio(next);
  };

  return (
    <>
      <header className="h-11 shrink-0 bg-[#111622] border-b border-white/10 px-2.5 sm:px-4 flex items-center justify-between gap-2 z-30">
        {/* Left: < Projects + Brand Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onNewProject}
            title="Projects & Templates"
            aria-label="Projects and Templates"
            className="h-8 px-2 rounded-lg bg-[#1A2233] hover:bg-[#232D42] text-slate-200 flex items-center gap-1 text-xs font-medium shrink-0 cursor-pointer transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4 text-slate-300" />
            <span className="hidden sm:inline">Projects</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
              JIT Studio
            </h1>
            {projectName.trim() && (
              <span className="hidden md:inline text-xs text-slate-400 truncate max-w-[180px]">
                · {projectName}
              </span>
            )}
          </div>
        </div>

        {/* Right: AI Director, Cloud Sync, Aspect Ratio Toggle, Save, Help (?), and Export HD (↑) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAiDirector}
            title="AI Director (Generate or Rebuild Cartoon Scene)"
            aria-label="Open AI Director"
            className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors border ${
              isAiDirectorOpen
                ? 'bg-violet-500 text-white border-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.45)]'
                : 'bg-violet-500/20 hover:bg-violet-500/32 text-violet-200 border-violet-400/45'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span className="sm:hidden">AI</span>
            <span className="hidden sm:inline">AI Director</span>
          </button>

          {(onSignInCloud || onSignOutCloud) && (
            <button
              type="button"
              onClick={cloudUserEmail ? onSignOutCloud : onSignInCloud}
              disabled={isCloudSyncing}
              title={
                cloudUserEmail
                  ? `Cloud Sync Active (${cloudUserName || cloudUserEmail}) — Click to Sign Out`
                  : 'Sign in with Google to Sync Projects Across Devices'
              }
              aria-label={cloudUserEmail ? 'Cloud Sync Active' : 'Sign in for Cloud Sync'}
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors border ${
                cloudUserEmail
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                  : 'bg-[#1A2233] hover:bg-[#232D42] text-slate-300 border-white/10'
              }`}
            >
              {isCloudSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300" />
              ) : cloudUserEmail ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span className="hidden lg:inline">
                {cloudUserEmail ? 'Synced' : 'Cloud Sync'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={cycleAspectRatio}
            title="Switch Stage Aspect Ratio (16:9 / 9:16 / 1:1)"
            aria-label="Switch Aspect Ratio"
            className="h-8 px-2 rounded-lg bg-[#1A2233] hover:bg-[#232D42] text-sky-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors border border-white/8"
          >
            {aspectRatio === '9:16' ? (
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            ) : aspectRatio === '1:1' ? (
              <SquareIcon className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <Monitor className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span>{aspectRatio}</span>
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            disabled={!hasCreatedProject}
            title="Save Project (Ctrl+S)"
            aria-label="Save Project"
            className="h-8 px-2.5 rounded-lg bg-[#1A2233] hover:bg-[#232D42] disabled:opacity-40 disabled:cursor-not-allowed text-emerald-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelp(true)}
            title="Studio Help & Touch Controls"
            aria-label="Studio Help"
            className="h-8 w-8 rounded-lg bg-[#1A2233] hover:bg-[#232D42] text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-sky-300" />
          </button>

          <button
            type="button"
            onClick={onExportVideo}
            disabled={isExporting}
            title="Export HD MP4 Video (H.264 + AAC)"
            aria-label="Export HD MP4 Video"
            className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Exporting...' : 'Export HD'}</span>
          </button>
        </div>
      </header>

      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#131824] border border-white/12 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">
                JIT 2D Studio — Quick Guide
              </h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="p-1 rounded-lg bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close help"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <li>
                <strong className="text-amber-300">2D Stage Canvas:</strong> Tap any character or prop to select it. Drag with 1 finger to position anywhere; drag the corner handle or pinch with 2 fingers to resize.
              </li>
              <li>
                <strong className="text-sky-300">Timeline &amp; New Scenes:</strong> Swipe horizontally under the red center playhead to scrub. Tap <strong className="text-white">+</strong> at the end of the scene bar to choose or upload a backdrop for a new scene.
              </li>
              <li>
                <strong className="text-emerald-300">Bottom Toolbar:</strong> Add characters from <strong className="text-white">LIBRARY</strong>, pick activities &amp; expressions, set Walk-To paths in <strong className="text-white">MOVE</strong>, flip/size, and record or type TTS voiceovers with auto lip-sync!
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
