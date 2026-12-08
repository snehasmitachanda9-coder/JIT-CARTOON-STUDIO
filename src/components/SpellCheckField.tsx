import React, { useMemo, useRef } from 'react';
import { Sparkles } from 'lucide-react';
import { analyzeSpelling, SpellIssue } from '../utils/spellCheck';

interface SpellCheckFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  onFocus?: () => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  multiline?: boolean;
  className?: string;
  surfaceClassName?: string;
  ariaLabel?: string;
}

export function SpellCheckField({
  value,
  onChange,
  onFocus,
  placeholder,
  maxLength,
  rows = 3,
  multiline = false,
  className = '',
  surfaceClassName = 'bg-[#070A11]',
  ariaLabel,
}: SpellCheckFieldProps) {
  const backdropRef = useRef<HTMLDivElement>(null);

  const { issues, correctedText, hasIssues } = useMemo(
    () => analyzeSpelling(value),
    [value]
  );

  const uniqueIssues = useMemo(() => {
    const seen = new Set<string>();
    const list: SpellIssue[] = [];
    for (const iss of issues) {
      const k = iss.word.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      list.push(iss);
      if (list.length >= 4) break;
    }
    return list;
  }, [issues]);

  const segments = useMemo(() => {
    if (issues.length === 0) return [{ text: value, isError: false }];
    const out: Array<{ text: string; isError: boolean }> = [];
    let cursor = 0;
    for (const iss of issues) {
      if (iss.start > cursor) {
        out.push({ text: value.slice(cursor, iss.start), isError: false });
      }
      out.push({ text: value.slice(iss.start, iss.end), isError: true });
      cursor = iss.end;
    }
    if (cursor < value.length) {
      out.push({ text: value.slice(cursor), isError: false });
    }
    return out;
  }, [value, issues]);

  const syncScroll = (target: HTMLTextAreaElement | HTMLInputElement) => {
    if (!backdropRef.current) return;
    backdropRef.current.scrollTop = target.scrollTop;
    backdropRef.current.scrollLeft = target.scrollLeft;
  };

  const handleApplySuggestion = (issue: SpellIssue, replacement: string) => {
    const before = value.slice(0, issue.start);
    const after = value.slice(issue.end);
    onChange(`${before}${replacement}${after}`);
  };

  const sharedPaddingClass = multiline
    ? 'px-3 py-2 text-xs sm:text-sm leading-relaxed'
    : 'px-3 py-1.5 text-xs leading-normal min-h-[38px]';

  // Strip any accidental opaque bg-* class passed in className so red wavy mirror remains visible underneath
  const sanitizedInputClass = className.replace(/\bbg-\S+/g, '').trim();
  const radiusClass = multiline ? 'rounded-xl' : 'rounded-lg';

  return (
    <div className="space-y-1.5 w-full">
      <div className={`relative w-full ${radiusClass} ${surfaceClassName}`}>
        {/* Scroll-synced transparent mirror overlay drawing #EF4444 red wavy underline */}
        <div
          ref={backdropRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 overflow-hidden text-transparent border border-transparent ${radiusClass} ${sharedPaddingClass} ${
            multiline ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
          }`}
        >
          {segments.map((seg, idx) =>
            seg.isError ? (
              <span
                key={`err-${idx}`}
                className="underline decoration-wavy decoration-[#EF4444] decoration-[1.5px] underline-offset-2 text-transparent"
              >
                {seg.text}
              </span>
            ) : (
              <span key={`ok-${idx}`}>{seg.text}</span>
            )
          )}
          {multiline && value.endsWith('\n') ? ' ' : null}
        </div>

        {multiline ? (
          <textarea
            rows={rows}
            value={value}
            spellCheck={true}
            aria-label={ariaLabel}
            onFocus={onFocus}
            onScroll={(e) => syncScroll(e.currentTarget)}
            onChange={(e) => {
              onChange(e.target.value);
              syncScroll(e.currentTarget);
            }}
            maxLength={maxLength}
            placeholder={placeholder}
            className={`relative z-10 block w-full bg-transparent resize-none ${sharedPaddingClass} ${sanitizedInputClass}`}
          />
        ) : (
          <input
            type="text"
            value={value}
            spellCheck={true}
            aria-label={ariaLabel}
            onFocus={onFocus}
            onScroll={(e) => syncScroll(e.currentTarget)}
            onChange={(e) => {
              onChange(e.target.value);
              syncScroll(e.currentTarget);
            }}
            maxLength={maxLength}
            placeholder={placeholder}
            className={`relative z-10 block w-full bg-transparent ${sharedPaddingClass} ${sanitizedInputClass}`}
          />
        )}
      </div>

      {/* Live Spelling Suggestion Bar + 1-Click Fix */}
      {uniqueIssues.length > 0 && (
        <div
          role="region"
          aria-label="Spelling suggestions"
          className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#121625] border border-rose-500/35 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {uniqueIssues.map((iss) => (
              <span
                key={`${iss.start}-${iss.word}`}
                className="inline-flex items-center gap-1 text-rose-200"
              >
                <span>⚠️ &ldquo;{iss.word}&rdquo; →</span>
                {iss.suggestions.slice(0, 2).map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleApplySuggestion(iss, sug)}
                    className="h-5 px-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-slate-950 border border-emerald-400/50 font-semibold cursor-pointer transition-colors"
                  >
                    {sug}
                  </button>
                ))}
              </span>
            ))}
          </div>

          {hasIssues && (
            <button
              type="button"
              onClick={() => onChange(correctedText)}
              className="h-6 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10.5px] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>Fix All Spelling</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
