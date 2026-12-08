import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  MessageSquarePlus,
  Trash2,
  Video,
  Volume2,
} from 'lucide-react';
import {
  DialogueLanguage,
  DialogueTurn2D,
  Scene2D,
  SceneActor2D,
  VoicePersona,
} from '../types/studio2d';
import {
  createNextDialogueTurn,
  detectScriptLanguage,
  DIALOGUE_LANGUAGES,
  getPersonaDefaults,
  guessPersonaFromActor,
  recalculateDialogueTurnTimings,
  VOICE_PERSONAS,
} from '../utils/dialogueScript';
import { SpellCheckField } from './SpellCheckField';

interface ConversationBuilderProps {
  scene: Scene2D;
  selectedActor: SceneActor2D | null;
  previewingTurnId: string | null;
  onUpdateScene: (patch: Partial<Scene2D>) => void;
  onSelectActor: (actorId: string) => void;
  onPreviewDialogueTurn: (turn: DialogueTurn2D) => void;
}

export function ConversationBuilder({
  scene,
  selectedActor,
  previewingTurnId,
  onUpdateScene,
  onSelectActor,
  onPreviewDialogueTurn,
}: ConversationBuilderProps) {
  const turns = scene.dialogueTurns || [];
  const speakers = scene.actors.filter((a) => a.actorType === 'character');
  const speakerPool = speakers.length > 0 ? speakers : scene.actors;
  const autoCloseUpOnSpeaker = Boolean(scene.camera?.autoFocusSpeaker);

  const commitTurns = (
    nextList: DialogueTurn2D[],
    extraScenePatch?: Partial<Scene2D>
  ) => {
    const { turns: timed, nextSceneDuration } = recalculateDialogueTurnTimings(
      nextList,
      scene.duration
    );
    onUpdateScene({
      ...extraScenePatch,
      dialogueTurns: timed,
      duration: nextSceneDuration,
    });
  };

  const handleAddNextTurn = () => {
    const nextTurn = createNextDialogueTurn(scene, selectedActor?.id);
    if (nextTurn.actorId) {
      onSelectActor(nextTurn.actorId);
    }
    commitTurns([...turns, nextTurn]);
  };

  const handleUpdateTurn = (
    turnId: string,
    patch: Partial<DialogueTurn2D>,
    invalidateAudio = false
  ) => {
    const nextList = turns.map((t) => {
      if (t.id !== turnId) return t;
      return {
        ...t,
        ...patch,
        ...(invalidateAudio ? { audioUrl: null, audioSignature: '' } : {}),
      };
    });
    commitTurns(nextList);
  };

  const handleMoveTurn = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= turns.length) return;
    const copy = [...turns];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    commitTurns(copy);
  };

  const handleDeleteTurn = (turnId: string) => {
    const nextList = turns.filter((t) => t.id !== turnId);
    commitTurns(nextList);
  };

  const handleToggleAutoCloseUp = () => {
    const baseCam = scene.camera || {
      preset: 'wide' as const,
      zoom: 1,
      focusX: 0.5,
      focusY: 0.56,
      autoFocusSpeaker: false,
    };
    onUpdateScene({
      camera: {
        ...baseCam,
        autoFocusSpeaker: !baseCam.autoFocusSpeaker,
      },
    });
  };

  const handleImportStageDialogue = () => {
    const imported: DialogueTurn2D[] = [];
    for (const actor of scene.actors) {
      const stepLines = (actor.steps || [])
        .map((st) => (st.dialogue || '').trim())
        .filter(Boolean);
      const lines =
        stepLines.length > 0
          ? stepLines
          : actor.dialogue.trim()
            ? [actor.dialogue.trim()]
            : [];
      for (const line of lines) {
        const persona = guessPersonaFromActor(actor);
        const { pitch, speed } = getPersonaDefaults(persona);
        imported.push({
          id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          actorId: actor.id,
          language: detectScriptLanguage(line, 'bn'),
          persona,
          speed,
          pitch,
          text: line,
          showBubble: true,
          closeUpZoom: false,
          startTime: 0,
          endTime: 2.5,
          audioUrl: null,
          audioSignature: '',
        });
      }
    }
    if (imported.length > 0) {
      commitTurns(imported);
    }
  };

  const hasStageDialogueToImport =
    turns.length === 0 &&
    scene.actors.some(
      (a) =>
        a.dialogue.trim().length > 0 ||
        Boolean(a.steps?.some((s) => (s.dialogue || '').trim().length > 0))
    );

  return (
    <div className="space-y-2 p-2.5 rounded-xl bg-[#101727] border border-emerald-400/30">
      {/* Header & Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
            <span>🗣️ গল্পের সংলাপ — কার পর কে বলবে</span>
            <span className="text-[10px] font-semibold text-slate-400">
              (Turn-by-Turn Story Conversation)
            </span>
          </div>
          <p className="text-[10px] text-slate-400">
            Bengali (বাংলা), English &amp; Hindi — auto-sequenced with zero overlap
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleAutoCloseUp}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
              autoCloseUpOnSpeaker
                ? 'bg-sky-500 text-slate-950 border-sky-300 font-bold'
                : 'bg-[#172034] text-slate-200 border-white/15 hover:border-white/30'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>
              Speaker Close-Up Zoom: {autoCloseUpOnSpeaker ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleAddNextTurn}
            disabled={speakerPool.length === 0}
            className="h-8 px-3 rounded-lg bg-gradient-to-r from-emerald-500 to-amber-500 hover:brightness-110 disabled:opacity-45 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>+ Add Next Dialogue Line</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {turns.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#0A0F1A] border border-dashed border-white/15 text-xs text-slate-300">
          <span>
            {speakerPool.length === 0
              ? 'Add at least 1 character on stage first, then build your conversation.'
              : 'No dialogue turns yet. Tap "+ Add Next Dialogue Line" to create Turn 1 → Turn 2 → Turn 3.'}
          </span>
          {hasStageDialogueToImport && (
            <button
              type="button"
              onClick={handleImportStageDialogue}
              className="h-7 px-2.5 rounded-lg bg-violet-500/25 hover:bg-violet-500/40 border border-violet-400/45 text-violet-100 text-[11px] font-semibold cursor-pointer"
            >
              Import Stage Dialogue into Turns
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {turns.map((turn, idx) => {
            const speaker =
              scene.actors.find((a) => a.id === turn.actorId) || speakerPool[0];
            const isPreviewing = previewingTurnId === turn.id;
            return (
              <div
                key={turn.id}
                className="p-2 rounded-xl bg-[#090E19] border border-white/12 space-y-2"
              >
                {/* Row 1: Turn Number, Time Window, Speaker Selector, Move Up/Down, Preview, Delete */}
                <div className="flex flex-wrap items-center gap-1.5 justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="h-6 px-2 rounded-md bg-amber-500 text-slate-950 text-[11px] font-extrabold flex items-center">
                      Turn {idx + 1}
                    </span>

                    <span className="h-6 px-2 rounded-md bg-[#141D2F] border border-white/10 font-mono-tabular text-[10px] text-emerald-300 font-semibold flex items-center">
                      {turn.startTime.toFixed(1)}s → {turn.endTime.toFixed(1)}s
                    </span>

                    <select
                      aria-label={`Speaker for Turn ${idx + 1}`}
                      value={speaker?.id || turn.actorId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const nextActor = scene.actors.find((a) => a.id === nextId);
                        const guessed = guessPersonaFromActor(nextActor);
                        const defs = getPersonaDefaults(guessed);
                        onSelectActor(nextId);
                        handleUpdateTurn(
                          turn.id,
                          {
                            actorId: nextId,
                            persona: guessed,
                            pitch: defs.pitch,
                            speed: defs.speed,
                          },
                          true
                        );
                      }}
                      className="h-7 px-2 rounded-lg bg-[#151F33] border border-white/15 text-xs font-semibold text-slate-100 focus:outline-none focus:border-amber-400 cursor-pointer"
                    >
                      {speakerPool.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveTurn(idx, -1)}
                      title="Move Up"
                      aria-label={`Move Turn ${idx + 1} Up`}
                      className="h-7 w-7 rounded-lg bg-[#151F33] hover:bg-[#202F4B] disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={idx === turns.length - 1}
                      onClick={() => handleMoveTurn(idx, 1)}
                      title="Move Down"
                      aria-label={`Move Turn ${idx + 1} Down`}
                      className="h-7 w-7 rounded-lg bg-[#151F33] hover:bg-[#202F4B] disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={!turn.text.trim() || isPreviewing}
                      onClick={() => {
                        if (speaker) onSelectActor(speaker.id);
                        onPreviewDialogueTurn(turn);
                      }}
                      title="Preview Voice"
                      aria-label={`Preview voice for Turn ${idx + 1}`}
                      className="h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {isPreviewing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      <span>{isPreviewing ? 'Speaking...' : 'Test Voice'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteTurn(turn.id)}
                      title="Delete Dialogue Turn"
                      aria-label={`Delete Turn ${idx + 1}`}
                      className="h-7 w-7 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Row 2: Dialogue Input Box (Auto-detects Bengali/Devanagari script + Live Spell-Check) */}
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <SpellCheckField
                      value={turn.text}
                      onFocus={() => {
                        if (speaker) onSelectActor(speaker.id);
                      }}
                      onChange={(val) => {
                        const detectedLang = detectScriptLanguage(val, turn.language);
                        handleUpdateTurn(
                          turn.id,
                          {
                            text: val,
                            language: detectedLang,
                          },
                          true
                        );
                      }}
                      surfaceClassName="bg-[#05080F]"
                      placeholder={`Type ${speaker?.name || 'character'} dialogue in বাংলা, English, or हिन्दी...`}
                      maxLength={400}
                      ariaLabel={`Dialogue for Turn ${idx + 1}`}
                      className="rounded-lg border border-white/15 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  {turn.audioUrl && (
                    <span
                      title="HD Neural Voice cached for Export"
                      className="text-[10px] font-bold text-emerald-400 whitespace-nowrap shrink-0"
                    >
                      HD Audio ✓
                    </span>
                  )}
                </div>

                {/* Row 3: Language + Persona + Speed/Pitch + Show Speech Bubble + Close-up Zoom */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {/* Language Selector */}
                  <div className="flex items-center gap-1 bg-[#121A2A] p-0.5 rounded-lg border border-white/10">
                    {DIALOGUE_LANGUAGES.map((lang) => {
                      const active = turn.language === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() =>
                            handleUpdateTurn(
                              turn.id,
                              { language: lang.id as DialogueLanguage },
                              true
                            )
                          }
                          className={`h-6 px-2 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {lang.id === 'en'
                            ? 'English'
                            : `${lang.label} (${lang.nativeLabel})`}
                        </button>
                      );
                    })}
                  </div>

                  {/* Voice Persona Selector */}
                  <div className="flex items-center gap-1 bg-[#121A2A] p-0.5 rounded-lg border border-white/10">
                    {VOICE_PERSONAS.map((vp) => {
                      const active = turn.persona === vp.id;
                      return (
                        <button
                          key={vp.id}
                          type="button"
                          onClick={() =>
                            handleUpdateTurn(
                              turn.id,
                              {
                                persona: vp.id as VoicePersona,
                                pitch: vp.defaultPitch,
                                speed: vp.defaultSpeed,
                              },
                              true
                            )
                          }
                          className={`h-6 px-2 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {vp.label} ({vp.bnLabel})
                        </button>
                      );
                    })}
                  </div>

                  {/* Speed Slider */}
                  <div className="flex items-center gap-1.5 bg-[#121A2A] px-2 py-0.5 rounded-lg border border-white/10">
                    <span className="text-[10px] text-slate-300">
                      Speed:{' '}
                      <strong className="text-amber-300">
                        {turn.speed.toFixed(1)}x
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0.7}
                      max={1.4}
                      step={0.05}
                      value={turn.speed}
                      onChange={(e) =>
                        handleUpdateTurn(
                          turn.id,
                          { speed: Number(e.target.value) },
                          true
                        )
                      }
                      aria-label={`Speed for Turn ${idx + 1}`}
                      className="w-16 accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Pitch Slider */}
                  <div className="flex items-center gap-1.5 bg-[#121A2A] px-2 py-0.5 rounded-lg border border-white/10">
                    <span className="text-[10px] text-slate-300">
                      Pitch:{' '}
                      <strong className="text-sky-300">
                        {turn.pitch.toFixed(2)}
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0.65}
                      max={1.45}
                      step={0.05}
                      value={turn.pitch}
                      onChange={(e) =>
                        handleUpdateTurn(
                          turn.id,
                          { pitch: Number(e.target.value) },
                          true
                        )
                      }
                      aria-label={`Pitch for Turn ${idx + 1}`}
                      className="w-16 accent-sky-400 cursor-pointer"
                    />
                  </div>

                  {/* Show Speech Bubble ON/OFF */}
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateTurn(turn.id, { showBubble: !turn.showBubble })
                    }
                    className={`h-7 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                      turn.showBubble
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-[#121A2A] border-white/10 text-slate-400'
                    }`}
                  >
                    {turn.showBubble ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    <span>Bubble: {turn.showBubble ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Per-Turn Speaker Close-Up Zoom */}
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateTurn(turn.id, { closeUpZoom: !turn.closeUpZoom })
                    }
                    className={`h-7 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                      turn.closeUpZoom
                        ? 'bg-sky-500/25 border-sky-400/55 text-sky-200'
                        : 'bg-[#121A2A] border-white/10 text-slate-400'
                    }`}
                  >
                    <Video className="w-3 h-3" />
                    <span>Close-Up: {turn.closeUpZoom ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
