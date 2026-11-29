import React, { useState } from 'react';
import {
  ArrowUpFromLine,
  ChevronLeft,
  HelpCircle,
  Save,
  X,
} from 'lucide-react';

interface TopHeaderProps {
  projectName: string;
  hasCreatedProject: boolean;
  isExporting: boolean;
  onNewProject: () => void;
  onSaveProject: () => void;
  onExportVideo: () => void;
}

export function TopHeader({
  projectName,
  hasCreatedProject,
  isExporting,
  onNewProject,
  onSaveProject,
  onExportVideo,
}: TopHeaderProps) {
  const [showHelp, setShowHelp] = useState(false);

  return (
    <>
      <header className="h-11 shrink-0 bg-[#111622] border-b border-white/10 px-2.5 sm:px-4 flex items-center justify-between gap-3 z-30">
        {/* Left: Back / Projects + Brand Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onNewProject}
            title="Projects & Templates"
            aria-label="Projects and Templates"
            className="h-8 px-2 rounded-lg bg-[#1A2233] hover:bg-[#232D42] text-slate-200 flex items-center gap-1 text-xs font-medium shrink-0 cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4 text-slate-300" />
            <span className="hidden sm:inline">Projects</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
              JIT Studio
            </h1>
            {projectName.trim() && (
              <span className="hidden sm:inline text-xs text-slate-400 truncate max-w-[160px] md:max-w-[240px]">
                · {projectName}
              </span>
            )}
          </div>
        </div>

        {/* Right: Save, Help (?), and Export (↑) */}
        <div className="flex items-center gap-1.5 shrink-0">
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
            title="Export 1080p HD Video"
            aria-label="Export Video"
            className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Exporting...' : 'Export'}</span>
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
                Studio Gestures &amp; Workflow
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
                <strong className="text-amber-300">3D Stage:</strong> Tap any character or prop to select it. Drag with 1 finger to move across the ground; pinch or twist with 2 fingers to resize or rotate.
              </li>
              <li>
                <strong className="text-sky-300">Center-Playhead Timeline:</strong> Swipe the timeline left or right underneath the red center line to scrub time accurately, or drag clip edges to trim duration.
              </li>
              <li>
                <strong className="text-emerald-300">Bottom Toolbar:</strong> Tap Library, Scene, Activity, Move, Rotate, Scale, or Voice to edit in the docked tray, then tap the checkmark when done.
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
