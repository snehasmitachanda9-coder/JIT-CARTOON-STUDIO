import React, { useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Plus, Upload, X } from 'lucide-react';
import {
  BACKGROUND_META,
  BackgroundId,
  CustomBackground2D,
} from '../types/studio2d';
import { getBackgroundThumbnailDataUrl } from '../canvas2d/backgrounds2d';

interface SceneBackgroundModalProps {
  open: boolean;
  nextSceneNumber: number;
  onConfirmAddScene: (
    backgroundId: BackgroundId,
    customBackground?: CustomBackground2D | null
  ) => void;
  onClose: () => void;
}

const ALL_BACKGROUNDS = Object.keys(BACKGROUND_META) as BackgroundId[];

export function SceneBackgroundModal({
  open,
  nextSceneNumber,
  onConfirmAddScene,
  onClose,
}: SceneBackgroundModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedBg, setSelectedBg] = useState<BackgroundId>('park');
  const [customBg, setCustomBg] = useState<CustomBackground2D | null>(null);

  const thumbnails = useMemo(() => {
    const map: Record<string, string> = {};
    if (typeof document === 'undefined') return map;
    for (const id of ALL_BACKGROUNDS) {
      map[id] = getBackgroundThumbnailDataUrl(id);
    }
    return map;
  }, []);

  if (!open) return null;

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const uploaded: CustomBackground2D = { url, name: file.name };
      setCustomBg(uploaded);
      onConfirmAddScene(selectedBg, uploaded);
      setCustomBg(null);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="choose-scene-bg-title"
    >
      <div
        className="w-full max-w-xl max-h-[88dvh] rounded-2xl bg-[#121826] border border-white/15 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#171F30] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="choose-scene-bg-title"
              className="text-sm sm:text-base font-bold text-slate-100 truncate"
            >
              Choose or Upload Background — Scene {nextSceneNumber}
            </h2>
            <p className="text-[11px] text-slate-400">
              Tap any 2D scene backdrop or upload your own photo/art to create the scene
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close background picker"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5 flex-1 studio-scroll">
          {/* Upload Custom Background Image */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0C111B] border border-sky-500/35">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4 text-sky-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-sky-100">
                  Upload Custom Background Image
                </div>
                <p className="text-[10px] text-slate-400 truncate">
                  {customBg ? customBg.name : 'PNG, JPG, WebP backdrop or illustration'}
                </p>
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImageUpload(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-9 px-3.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Photo</span>
            </button>
          </div>

          {/* 10 Built-in Illustrated 2D Backgrounds */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {ALL_BACKGROUNDS.map((bgId) => {
              const meta = BACKGROUND_META[bgId];
              const active = selectedBg === bgId && !customBg;
              const thumb = thumbnails[bgId];
              return (
                <button
                  key={bgId}
                  type="button"
                  onClick={() => {
                    setSelectedBg(bgId);
                    setCustomBg(null);
                    onConfirmAddScene(bgId, null);
                  }}
                  className={`group rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400 ring-1 ring-amber-400 bg-amber-500/12'
                      : 'border-white/12 hover:border-amber-400/60 bg-[#0D131F]'
                  }`}
                >
                  <div className="aspect-video w-full bg-[#090D16] overflow-hidden relative">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={meta.label}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${meta.gradient}`}
                      />
                    )}
                  </div>
                  <div className="p-2">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {meta.label}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {meta.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#0D121D] border-t border-white/10 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirmAddScene(selectedBg, customBg)}
            className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Scene</span>
          </button>
        </div>
      </div>
    </div>
  );
}
