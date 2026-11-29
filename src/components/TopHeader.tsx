import React, { useState } from 'react';
import {
  Clapperboard,
  Download,
  FolderPlus,
  Maximize2,
  Minimize2,
  Redo2,
  Save,
  Smartphone,
  Undo2,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface TopHeaderProps {
  projectName: string;
  hasCreatedProject: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isFullscreen: boolean;
  isExporting: boolean;
  onNewProject: () => void;
  onSaveProject: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleFullscreen: () => void;
  onExportVideo: () => void;
}

export function TopHeader({
  projectName,
  hasCreatedProject,
  canUndo,
  canRedo,
  isFullscreen,
  isExporting,
  onNewProject,
  onSaveProject,
  onUndo,
  onRedo,
  onToggleFullscreen,
  onExportVideo,
}: TopHeaderProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      <header className="h-10 sm:h-11 shrink-0 bg-[#111622] border-b border-white/10 px-2.5 sm:px-4 flex items-center justify-between gap-2 z-30">
        {/* Compact Non-Truncating Brand Title + Live Project Name */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Clapperboard className="w-4 h-4 text-amber-400" />
          </div>
          <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            JIT Studio
          </h1>
          {projectName.trim() && (
            <div className="hidden md:flex items-center gap-1.5 min-w-0">
              <span className="text-slate-600 text-xs">/</span>
              <span className="px-2 py-0.5 rounded-md bg-[#1A2233] border border-white/10 text-xs font-medium text-amber-300 truncate max-w-[150px] lg:max-w-[230px]">
                {projectName}
              </span>
            </div>
          )}
        </div>

        {/* Neatly Grouped Toolbar Controls: Project (Save/New) | History (Undo/Redo) | View & Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Group 1: Save & New */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0F18] border border-white/8">
            <button
              type="button"
              onClick={onSaveProject}
              disabled={!hasCreatedProject}
              title="Save Project (Ctrl+S)"
              aria-label="Save Project"
              className="h-7 px-2 sm:px-2.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-200 text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden lg:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={onNewProject}
              title="New or Saved Projects"
              aria-label="New Project"
              className="h-7 px-2 sm:px-2.5 rounded-md hover:bg-[#1D2638] text-sky-300 text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">New</span>
            </button>
          </div>

          {/* Group 2: Undo / Redo */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0B0F18] border border-white/8">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="h-7 w-7 rounded-md hover:bg-[#1D2638] disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="h-7 w-7 rounded-md hover:bg-[#1D2638] disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* PWA Install Button (Desktop lg+) */}
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="hidden xl:flex h-8 px-2.5 rounded-lg bg-[#1A2130] hover:bg-[#232C3F] border border-white/10 text-sky-300 text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}
          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="hidden xl:flex h-8 px-2.5 rounded-lg bg-[#1A2130] hover:bg-[#232C3F] border border-white/10 text-sky-300 text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className={`h-8 px-2 sm:px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isFullscreen
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-200 hover:bg-sky-500/25'
                : 'bg-[#1A2130] hover:bg-[#232C3F] border-white/10 text-slate-200'
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden md:inline">Exit Full</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
                <span className="hidden md:inline">Fullscreen</span>
              </>
            )}
          </button>

          {/* Export Video */}
          <button
            type="button"
            onClick={onExportVideo}
            disabled={isExporting}
            className="h-8 px-2.5 sm:px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isExporting ? 'Exporting...' : 'Export'}
            </span>
            <span className="sm:hidden">{isExporting ? '...' : 'Export'}</span>
          </button>
        </div>
      </header>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#131824] border border-white/12 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Install JIT 3D Cartoon Studio
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 rounded-lg bg-white/5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
